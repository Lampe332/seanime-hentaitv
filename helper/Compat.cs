using System.Web.Script.Serialization;

internal static class Compat
{
    // Keep the default null type resolver. Only explicit target types are allowed.
    public static JavaScriptSerializer Json() => new() { MaxJsonLength = 16_000_000, RecursionLimit = 64 };

    // Task.WaitAsync is unavailable in .NET Framework. As on .NET 8, timeouts
    // stop waiting while the caller disposes its WebView and window.
    public static async Task WaitAsync(this Task task, TimeSpan timeout)
    {
        using var cancel = new CancellationTokenSource();
        if (await Task.WhenAny(task, Task.Delay(timeout, cancel.Token)) != task)
            throw new TimeoutException();
        cancel.Cancel();
        await task;
    }

    public static async Task<T> WaitAsync<T>(this Task<T> task, TimeSpan timeout)
    {
        await ((Task)task).WaitAsync(timeout);
        return await task;
    }
}
