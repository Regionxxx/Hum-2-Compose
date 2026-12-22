"""Local inference adapter for the 10-second PaSST OpenMIC checkpoint.

Model and input settings: https://github.com/kkoutini/passt_hear21
Label order: https://github.com/cosmir/openmic-2018/blob/master/class-map.json
"""
import torch
from torch.nn import functional as F
from torchaudio.compliance.kaldi import get_mel_banks

LABELS = ('accordion', 'banjo', 'bass', 'cello', 'clarinet', 'cymbals', 'drums',
          'flute', 'guitar', 'mallet_percussion', 'mandolin', 'organ', 'piano',
          'saxophone', 'synthesizer', 'trombone', 'trumpet', 'ukulele', 'violin', 'voice')


class OpenMic:
    def __init__(self, path):
        self.weights = torch.load(path, map_location='cpu', weights_only=True)
        self.window = torch.hann_window(800, periodic=False)
        self.filters = get_mel_banks(128, 1024, 32000, 0, 15000, 100, -500, 1)[0]

    @torch.inference_mode()
    def predict(self, signal):
        """One 32 kHz mono clip, up to 10 s. Return independent tag scores."""
        w = self.weights

        def norm(x, key, eps=1e-6):
            return F.layer_norm(x, (768,), w[key+'.weight'], w[key+'.bias'], eps)

        def linear(x, key):
            return F.linear(x, w[key+'.weight'], w[key+'.bias'])

        audio = signal[1:] - .97 * signal[:-1]
        dft = torch.stft(audio, 1024, hop_length=320, win_length=800,
                         window=self.window, return_complex=True)
        power = self.filters @ dft[:-1].abs().square()
        mel = ((power + 1e-5).log() + 4.5) / 5
        patches = F.conv2d(mel[None, None], w['patch_embed.proj.weight'],
                           w['patch_embed.proj.bias'], stride=10)
        patches += w['time_new_pos_embed'][..., :patches.shape[-1]]
        patches += w['freq_new_pos_embed']
        tokens = torch.cat((w['cls_token'], w['dist_token']), dim=1) + w['new_pos_embed']
        x = torch.cat((tokens, patches.flatten(2).transpose(1, 2)), dim=1)
        for i in range(12):
            prefix = f'blocks.{i}.'
            qkv = linear(norm(x, prefix+'norm1'), prefix+'attn.qkv')
            q, k, v = qkv.view(1, x.size(1), 3, 12, 64).permute(2, 0, 3, 1, 4)
            attention = F.scaled_dot_product_attention(q, k, v)
            x = x + linear(attention.transpose(1, 2).reshape_as(x), prefix+'attn.proj')
            hidden = F.gelu(linear(norm(x, prefix+'norm2'), prefix+'mlp.fc1'))
            x = x + linear(hidden, prefix+'mlp.fc2')
        features = norm(x[:, :2], 'norm').mean(1)
        return linear(norm(features, 'head.0', 1e-5), 'head.1').sigmoid()[0]
