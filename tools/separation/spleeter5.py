"""Deezer five-source checkpoints converted by matthewbae (logits ONNX v1)."""
import numpy as np
import onnxruntime as ort
import torch

DIGESTS = {
    "drums": "6f9343d65b5d56ba27d4dc0d5df026304c4437802b90d60e615063e56c7d87fe",
    "bass": "a06adb692990dd3bb9aabf1cf3068b93036d1f6ae1aba68dc59a2d2230fdc650",
    "piano": "0c11f8124dc5dfe60229dd8c42c003d195aeae7830c8c7b598a84b29770e2d38",
    "other": "9638fb7dbc8a3bdcf28d68dd1a4c0bf57d5af339d434f9ccd53d6f0c0744b039",
    "vocals": "26b640cfd7f782dbc4a6de0e1f85590ce86529d7c1bff78e4c0fc4551d4d97bd"
}


def make_spleeter():
    from separate import checked
    options = ort.SessionOptions()
    options.intra_op_num_threads = 4
    options.inter_op_num_threads = 1
    options.add_session_config_entry('session.intra_op.allow_spinning', '0')
    nets = []
    for stem, digest in DIGESTS.items():
        path = checked('spleeter-5stem-'+stem+'-logits-fp16.onnx', digest)
        nets.append(ort.InferenceSession(str(path), options, providers=['CPUExecutionProvider']))
    win = torch.hann_window(4096, periodic=True)
    # Periodic Hann, 75% overlap. The explicit guard covers the entire overlap-add edge.
    def separate(x):
        n = x.shape[-1]
        padded = torch.nn.functional.pad(x, (3072, 4096))
        z = torch.stft(padded, 4096, 1024, window=win, center=False, return_complex=True)
        frames = z.shape[-1]
        if frames > 512:
            raise ValueError('Use excerpts up to 11 seconds for this benchmark.')
        mag = z[:, :1024].abs().transpose(1, 2)
        feat = np.zeros((1, 2, 512, 1024), np.float32)
        feat[0, :, :frames] = mag.numpy()
        logits = torch.stack([torch.from_numpy(session.run(None, {session.get_inputs()[0].name: feat})[0]
                                [0, :, :frames]) for session in nets])
        # Squared ratio of the jointly normalized estimated magnitudes.
        mask = torch.softmax(logits * 2, dim=0).transpose(2, 3)
        mask = torch.cat((mask, mask.mean(2, keepdim=True).expand(-1, -1, 1025, -1)), 2)
        spec = mask*z
        y = torch.istft(spec.flatten(0,1), 4096, 1024, window=win, center=True, length=n+1024)
        return y[:,1024:].reshape(len(nets), 2, n)
    return list(DIGESTS), separate
