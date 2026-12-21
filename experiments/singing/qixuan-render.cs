using System;
using System.Text;
using System.Linq;
using System.IO;
using System.Threading;
using System.Threading.Tasks;
using System.Collections.Concurrent;
using OpenUtau.Core;
using OpenUtau.Core.Format;
using OpenUtau.Core.Ustx;
using OpenUtau.Core.Util;
using OpenUtau.Classic;
using Serilog;

class QueueContext : SynchronizationContext {
    private readonly BlockingCollection<Action> events = new();
    public override void Post(SendOrPostCallback cb,object arg) => events.Add(()=>cb(arg));
    public void Enqueue(Action a) => events.Add(a);
    public void Pump(Func<bool> done, int seconds=90) {
        DateTime end=DateTime.UtcNow.AddSeconds(seconds);
        while(!done()) {
            if(DateTime.UtcNow>end) throw new TimeoutException("Render timed out.");
            if(events.TryTake(out var next,30)) next();
        }
    }
    public void Wait(Task task) {
        Pump(()=>task.IsCompleted,240);
        task.GetAwaiter().GetResult();
    }
}

class SongDemo {
    [STAThread]
    public static int Main(string[] args) {
        try {
            Console.OutputEncoding = Encoding.UTF8;
            Encoding.RegisterProvider(CodePagesEncodingProvider.Instance);
            Log.Logger=new LoggerConfiguration().MinimumLevel.Information().WriteTo.Console().CreateLogger();
            var queue = new QueueContext();
            SynchronizationContext.SetSynchronizationContext(queue);
            var sched=TaskScheduler.FromCurrentSynchronizationContext();
            Directory.CreateDirectory(PathManager.Inst.CachePath);
            ToolsManager.Inst.Initialize();
            var doc=DocManager.Inst;
            doc.PostOnUIThread=queue.Enqueue;
            doc.Initialize(Thread.CurrentThread,sched);
            SingerManager.Inst.Initialize();
            foreach (var s in SingerManager.Inst.Singers.Values) Console.WriteLine("Singer: "+s.Id+" "+s.Name+" "+s.SingerType);
            Console.WriteLine("Onnx: "+Preferences.Default.OnnxRunner);
            var project=Ustx.Load(Path.GetFullPath(args[0]));
            doc.ExecuteCmd(new LoadProjectNotification(project));
            var part=project.parts.OfType<UVoicePart>().Single();
            var track=project.tracks[0];
            Console.WriteLine("LOADED "+track.Singer?.Name+" "+track.Phonemizer.GetType().Name+" "+track.RendererSettings.Renderer);
            if(track.Singer?.Found!=true || track.RendererSettings.Renderer?.ToString()!="DIFFSINGER") throw new Exception("Missing singer or renderer");
            queue.Pump(()=>part.PhonemesUpToDate && project.parts.OfType<UWavePart>().All(w=>w.Samples!=null));
            Console.WriteLine("NOTES "+string.Concat(part.notes.Select(n=>n.lyric))+" PHONES "+string.Join(" ",part.phonemes.Select(p=>p.phoneme+"@"+p.position)));
            Console.WriteLine("MUTES "+string.Join(" ",project.tracks.Select(t=>t.Muted)));
            if(part.phonemes.Count<9 || part.phonemes.Any(p=>p.phoneme=="error")) throw new Exception("Incomplete phonemization");
            var player=PlaybackManager.Inst;
            string target=Path.GetFullPath(args[1]);
            Directory.CreateDirectory(target);
            if(args.Length>=3 && args[2]=="auto") {
                queue.Pump(()=>part.renderPhrases.Count>0);
                Console.WriteLine("PITCH: "+part.renderPhrases.Count);
                new OpenUtau.Core.Editing.LoadRenderedPitch().Run(project,part,part.notes.ToList(),doc);
                queue.Pump(()=>part.curves.Count>0 || part.maskedCurves.Count>0,10);
                Console.WriteLine("CURVES: "+string.Join(" ",part.curves.Select(c=>c.abbr+" "+c.xs.Count)));
                Ustx.Save(Path.GetFullPath(args[3]), project);
                return 0;
            }
            queue.Wait(player.RenderToFiles(project,Path.Combine(target,"tracks.wav")));
            queue.Wait(player.RenderMixdown(project,Path.Combine(target,"mix.wav")));
            if(!File.Exists(Path.Combine(target,"mix.wav"))) throw new Exception("No mix");
            Console.WriteLine("DONE");
            return 0;
        } catch(Exception ex) {
            Console.Error.WriteLine(ex.ToString());
            return 1;
        }
    }
}
