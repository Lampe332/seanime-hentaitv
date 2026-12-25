// Template for one Seanime marketplace plugin. The generator inserts a local,
// versioned bundle of the provider and .NET files, without remote code downloads.
function init() {
  $ui.register(function (ctx) {
    const version = "__VERSION__"
    const providerId = "hentaitv-managed"
    const command = "C:/Program Files/dotnet/dotnet.exe"
    const session = "http://127.0.0.1:43769/session"
    const notify = message => ctx.toast.error("Hentai.tv · " + message)
    let ready = false
    let pending = false
    let failures = 0

    function heartbeat() {
      if (pending) return
      pending = true
      fetch(session, {
        method:"POST", headers:{"X-Seanime-Provider":"hentaitv"}, body:"{}", timeout:3
      }).then(r => {
        pending = false
        if (r.status !== 204) { failed(); return }
        ready = true
        failures = 0
      }).catch(() => { pending = false; failed() })
    }
    function failed() {
      failures++
      if (failures === 6) notify(ready ? "Helper stopped. Reload the plugin to start it again." :
        "Helper unavailable. Check .NET 8 Desktop x64, WebView2 and port 43769.")
    }
    function install() {
      if (typeof $os === "undefined" || $os.platform !== "windows" || $os.arch !== "amd64")
        throw new Error("Windows x64 and the system permission are required.")
      const config = $filepath.toSlash($os.configDir())
      if (!/^[A-Za-z]:\/Users\/[^/\\]+\/AppData\/Roaming$/i.test(config))
        throw new Error("Only the standard Windows AppData location is supported.")
      const directory = config + "/Seanime/HentaiTV/" + version
      const destination = config + "/Seanime/extensions/" + providerId + ".json"
      const files = __FILES__
      const manifest = __PROVIDER__
      function same(file, expected) {
        let bytes
        try { bytes = $os.readFile(file) }
        catch (e) {
          if (/cannot find|not found|no such file|nicht finden|does not exist/i.test(String(e))) return false
          throw e
        }
        return Buffer.from(bytes).toString("base64") === expected
      }
      function put(file, content) {
        if (same(file, content)) return false
        $os.writeFile(file, Buffer.from(content,"base64"), 384)
        if (!same(file,content)) throw new Error("Installation check failed for " + $filepath.base(file))
        return true
      }
      $os.mkdirAll(directory,448)
      for (const name of Object.keys(files)) put(directory + "/" + name, files[name])
      const changed = put(destination, Buffer.from(manifest, "utf8").toString("base64"))
      const process = $osExtra.asyncCmd(command, "exec", directory + "/HentaiTV.dll", "--seanime")
      process.run(function (_,err,exitCode) {
        if (typeof exitCode === "number" && exitCode !== 0) notify("Helper exited with code " + exitCode)
      })
      ctx.setInterval(heartbeat,2000)
      ctx.setTimeout(heartbeat,700)
      // Ask Seanime to activate the provider through its own consent dialog.
      // This is deliberately deferred until the plugin has finished loading.
      if (changed) ctx.setTimeout(function () {
        ctx.extensions.enable(providerId)
          .then(() => ctx.toast.success("Hentai.tv · Provider enabled"))
          .catch(() => ctx.toast.info("Hentai.tv · Reload extensions after enabling the provider."))
      }, 900)
    }
    try { install() } catch (e) { notify(String(e).slice(0,250)) }
  })
}
