using System;
using System.IO;
using System.Diagnostics;
using System.Windows;
using System.Windows.Media;
using System.Windows.Shell;
using System.Windows.Interop;
using System.Threading.Tasks;
using System.Runtime.InteropServices;
using Microsoft.Web.WebView2.Wpf;
using Microsoft.Web.WebView2.Core;

[assembly: System.Reflection.AssemblyTitle("ScKaibunshoStudio Open")]
[assembly: System.Reflection.AssemblyProduct("ScKaibunshoStudio Open")]
[assembly: System.Reflection.AssemblyVersion("4.0.0.0")]

class Studio : Window {
    const string Product = "ScKaibunshoStudio Open";
    static readonly string Root = AppDomain.CurrentDomain.BaseDirectory;
    static readonly string Work = Environment.GetEnvironmentVariable("SC_WORK") ?? Path.Combine(Root, "开放版作品");
    static readonly bool Test = Environment.GetEnvironmentVariable("SC_EXE_CHECK") == "1";
    static readonly string LogPath = Path.Combine(Work, Test ? "窗口检查.log" : "窗口日志.txt");
    static readonly object Gate = new object();
    [DllImport("kernel32.dll", CharSet=CharSet.Unicode)]
    static extern bool SetDllDirectory(string path);
    [DllImport("user32.dll")] static extern bool ReleaseCapture();
    [DllImport("user32.dll")] static extern IntPtr SendMessage(IntPtr hwnd,int message,IntPtr wp,IntPtr lp);
    [StructLayout(LayoutKind.Sequential)] struct Box {public int Left, Top, Right, Bottom;}
    [StructLayout(LayoutKind.Sequential)] struct MonitorInfo {public int Size;public Box Monitor,Work; public int Flags;}
    [StructLayout(LayoutKind.Sequential)] struct Limits {public int X,Y,Width,Height,Left,Top,MinX,MinY,MaxX,MaxY;}
    [DllImport("user32.dll")] static extern IntPtr MonitorFromWindow(IntPtr hwnd,int flags);
    [DllImport("user32.dll",CharSet=CharSet.Auto)] static extern bool GetMonitorInfo(IntPtr handle,ref MonitorInfo info);
    [DllImport("dwmapi.dll")] static extern int DwmSetWindowAttribute(IntPtr hwnd,int attr,ref int value,int size);
    static MonitorInfo ScreenArea(IntPtr hwnd){
        var info=new MonitorInfo { Size=Marshal.SizeOf(typeof(MonitorInfo)) };
        GetMonitorInfo(MonitorFromWindow(hwnd,2),ref info);return info;
    }
    IntPtr BoundsHook(IntPtr hwnd,int msg,IntPtr w,IntPtr l,ref bool handled){
        if(msg==0x24){
            var m=ScreenArea(hwnd);
            if(m.Work.Right<=m.Work.Left)return IntPtr.Zero;
            var lim=(Limits)Marshal.PtrToStructure(l,typeof(Limits));
            lim.Left=m.Work.Left-m.Monitor.Left;lim.Top=m.Work.Top-m.Monitor.Top;
            lim.Width=m.Work.Right-m.Work.Left;lim.Height=m.Work.Bottom-m.Work.Top;
            Marshal.StructureToPtr(lim,l,false);handled=true;
        }
        return IntPtr.Zero;
    }
    void FitScreen(){
        if(!IsLoaded||WindowState==WindowState.Minimized)return;
        var hwnd=new WindowInteropHelper(this).Handle;
        bool max=WindowState==WindowState.Maximized;
        int corner=max?1:2;
        DwmSetWindowAttribute(hwnd,33,ref corner,4);
        if(!max){web.Margin=new Thickness(0);return;}
        var area=ScreenArea(hwnd).Work;
        var a=PointToScreen(new Point(0,0));var b=PointToScreen(new Point(ActualWidth,ActualHeight));
        var dpi=HwndSource.FromHwnd(hwnd).CompositionTarget.TransformToDevice;
        web.Margin=new Thickness(Math.Max(0,area.Left-a.X)/dpi.M11,Math.Max(0,area.Top-a.Y)/dpi.M22,
            Math.Max(0,b.X-area.Right)/dpi.M11,Math.Max(0,b.Y-area.Bottom)/dpi.M22);
    }
    async Task AnimateOut(){
        if(!SystemParameters.ClientAreaAnimation||web.CoreWebView2==null)return;
        try{
            if(await web.ExecuteScriptAsync("!matchMedia('(prefers-reduced-motion: reduce)').matches && (document.body.classList.add('leaving'),true)")=="true")
                await Task.Delay(145);
        }catch{}
    }
    Process server;
    WebView2 web;
    bool exiting;
    static void Log(string value){ lock(Gate) File.AppendAllText(LogPath,value+Environment.NewLine); }
    [STAThread] static void Main(){
        Directory.CreateDirectory(Work);
        bool first;
        using(var mutex=new System.Threading.Mutex(true,"Local\\ScKaibunshoStudioOpenV1"+(Test?"Check":""),out first)){
            if(!first){ MessageBox.Show("工作台已经打开。",Product);return; }
            File.WriteAllText(LogPath,"");
            SetDllDirectory(Path.Combine(Root,"runtime"));
            try { new Application().Run(new Studio()); }
            catch(Exception e){Log(e.ToString());if(!Test)MessageBox.Show(e.Message,Product);}
        }
    }
    Studio() {
        Title=Product;
        Width=Math.Min(1520,SystemParameters.WorkArea.Width*.94);
        Height=Math.Min(960,SystemParameters.WorkArea.Height*.94);
        MinWidth=Math.Min(980,SystemParameters.WorkArea.Width);MinHeight=Math.Min(620,SystemParameters.WorkArea.Height);WindowStartupLocation=WindowStartupLocation.CenterScreen;
        WindowStyle=WindowStyle.None;
        Background=new SolidColorBrush(Color.FromRgb(16,16,16));
        WindowChrome.SetWindowChrome(this,new WindowChrome { CaptionHeight=0,ResizeBorderThickness=new Thickness(6),
            CornerRadius=new CornerRadius(0), GlassFrameThickness=new Thickness(0),UseAeroCaptionButtons=false });
        if(Test){ShowInTaskbar=false;ShowActivated=false;Opacity=0;Left=-3000;Top=10;WindowStartupLocation=WindowStartupLocation.Manual;}
        web=new WebView2();
        Content=web;
        SourceInitialized+=delegate {HwndSource.FromHwnd(new WindowInteropHelper(this).Handle).AddHook(BoundsHook);};
        Loaded+=delegate { FitScreen(); };
        SizeChanged+=delegate {Dispatcher.BeginInvoke(new Action(FitScreen));};
        StateChanged+=async delegate{
            await Dispatcher.InvokeAsync(new Action(FitScreen));
            if(!IsLoaded||exiting)return;
            if(WindowState!=WindowState.Minimized&&web.CoreWebView2!=null){
                try{await web.ExecuteScriptAsync("document.body.classList.remove('leaving')");}catch{}
            }
        };
        Loaded+=async delegate {try{await Open();}catch(Exception e){Log(e.ToString());if(!Test)MessageBox.Show(e.Message,Title);exiting=true;Close();}};
        Closing+=async (sender,args)=>{
            if(exiting||web.CoreWebView2==null)return;
            args.Cancel=true;
            try{
                if(await web.ExecuteScriptAsync("window.canExit ? canExit() : true")!="true"){
                    await web.ExecuteScriptAsync("void requestExit()");
                    return;
                }
            }catch{}
            await AnimateOut();exiting=true;await Dispatcher.InvokeAsync(new Action(Close));
        };
        Closed+=delegate {
            web.Dispose();
            if(server!=null&&!server.HasExited)server.StandardInput.Close();
        };
    }
    async Task Open(){
        string python=Environment.GetEnvironmentVariable("SC_PYTHON")??Path.Combine(Root,@".venv\Scripts\python.exe");
        if(!File.Exists(python))throw new Exception("请先创建 .venv，或用 SC_PYTHON 指定 Python 的绝对路径。");
        var start=new ProcessStartInfo(python,"-X utf8 -B -u studio/server.py --desktop");
        start.WorkingDirectory=Root;start.UseShellExecute=false;start.CreateNoWindow=true;
        start.RedirectStandardOutput=true;start.RedirectStandardError=true;start.RedirectStandardInput=true;
        start.StandardErrorEncoding=System.Text.Encoding.UTF8;
        server=Process.Start(start);
        server.ErrorDataReceived+=(s,e)=>{if(e.Data!=null)Log(e.Data);};
        server.BeginErrorReadLine();
        var first=server.StandardOutput.ReadLineAsync();
        if(await Task.WhenAny(first,Task.Delay(30000))!=first||first.Result==null||!first.Result.StartsWith("http://127.0.0.1:"))
            throw new Exception("后台启动失败，请查看开放版作品目录中的窗口日志。");
        string url=first.Result.Trim()+"/";
        // The small local server writes only a startup URL and window lifecycle messages.
        var env=await CoreWebView2Environment.CreateAsync(null,Path.Combine(Work,"缓存",Test?"窗口自检":"桌面"));
        await web.EnsureCoreWebView2Async(env);
        var core=web.CoreWebView2;
        core.Settings.AreDefaultContextMenusEnabled=false;
        core.Settings.AreBrowserAcceleratorKeysEnabled=false;
        core.Settings.IsStatusBarEnabled=false;
        core.NavigationStarting+=(s,e)=>{if(e.Uri!=url)e.Cancel=true;};
        core.NewWindowRequested+=(s,e)=>{e.Handled=true;};
        core.WebMessageReceived+=async (s,e)=>{
            if(e.Source!=url)return;
            switch(e.TryGetWebMessageAsString()){
                case "drag": ReleaseCapture();SendMessage(new WindowInteropHelper(this).Handle,0xA1,(IntPtr)2,IntPtr.Zero);break;
                case "min": await AnimateOut();if(IsLoaded)WindowState=WindowState.Minimized;break;
                case "max": WindowState=WindowState==WindowState.Maximized?WindowState.Normal:WindowState.Maximized;break;
                case "close": Close();break;
                case "saved": Close();break;
            }
        };
        core.Navigate(url);
        if(Test){
            for(int i=0;i<60;i++){
                await Task.Delay(350);
                if(await web.ExecuteScriptAsync("!!document.querySelector('.projects-home')")=="true"){
                    Log("首页已加载");Log(await web.ExecuteScriptAsync("document.querySelectorAll('nav button').length"));
                    Log(await web.ExecuteScriptAsync("!!document.createElement('canvas').getContext('2d')"));
                    WindowState=WindowState.Maximized;await Task.Delay(400);FitScreen();UpdateLayout();
                    var edge=web.PointToScreen(new Point(web.ActualWidth,web.ActualHeight));
                    var area=ScreenArea(new WindowInteropHelper(this).Handle).Work;
                    Log("窗口内容底边 "+edge.Y+"，工作区底边 "+area.Bottom+"，右边 "+edge.X+" / "+area.Right);
                    WindowState=WindowState.Normal;await Task.Delay(200);
                    exiting=true;Close();return;
                }
            }
            throw new Exception("检查超时");
        }
    }
}
