// The build embeds the provider, helper and notices. Only a missing WebView2 runtime requires Microsoft setup.
function init() {
  $ui.register(function (ctx) {
    const version = "__VERSION__"
    const providerId = "hentaitv-managed"
    const launch = __LAUNCH__
    const session = __SESSION__
    const notify = message => ctx.toast.error("Hentai.tv · " + message)
    const files = __FILES__
    const manifest = __PROVIDER__
    let ready = false
    let pending = false
    let stopped = false
    let failures = 0
    let destination
    let setupChecks = 0
    let retried = false
    const runtimeErrors = {
      41: "Cannot check WebView2. Start Seanime as a standard user.",
      42: "Microsoft WebView2 setup file unavailable. Reload the plugin.",
      43: "Microsoft WebView2 installer verification failed. Setup was cancelled.",
      44: "Microsoft WebView2 setup failed. Check Windows installation policies and reload the plugin.",
      45: "WebView2 setup timed out. Wait for Microsoft setup to finish, then reload the plugin.",
      46: "Microsoft setup finished but WebView2 is still unavailable. Restart Seanime.",
      47: "WebView2 setup was declined. Reload this plugin when you are ready to install it."
    }

    function stop(message) {
      if (!stopped) notify(message)
      stopped = true
    }

    function start() {
      try {
        $osExtra.asyncCmd(...launch).run(function (_, err, exitCode) {
          if (typeof exitCode !== "number" || exitCode === 0) return
          stop(exitCode === 20 ? "Helper verification failed. Reload the plugin." :
            "Helper could not start (" + exitCode + "). Check Windows PowerShell and port 43769.")
        })
      } catch (_) {
        stop("Cannot start the helper. Check the system grant and Windows PowerShell.")
      }
    }

    function put(file, content) {
      let bytes
      try {
        bytes = $os.readFile(file)
      } catch (readError) {
        // A localized Windows error cannot reliably distinguish a missing file
        // from access denied. Only a successful exclusive create proves absence.
        try {
          $os.openFile(file, $os.O_CREATE | $os.O_EXCL | $os.O_WRONLY, 384).close()
        } catch (_) {
          throw new Error("Cannot read or create " + $filepath.base(file) + ". Check file permissions.")
        }
      }
      if (bytes && Buffer.from(bytes).toString("base64") === content) return false
      $os.writeFile(file, Buffer.from(content, "base64"), 384)
      if (Buffer.from($os.readFile(file)).toString("base64") !== content)
        throw new Error("Installation check failed for " + $filepath.base(file))
      return true
    }

    function activate() {
      // Writing the manifest does not add it to Seanime's live provider registry.
      // Ask once after an install or update, never on an unchanged restart.
      const changed = put(destination, Buffer.from(manifest, "utf8").toString("base64"))
      if (!changed) return
      ctx.extensions.enable(providerId)
        .then(() => ctx.toast.success("Hentai.tv is ready. Select Online Streaming → Sub → Hentai.tv."))
        .catch(() => ctx.toast.info("Hentai.tv installed but not activated. Enable Hentai.tv in Extensions or restart the Seanime server."))
    }

    function failed() {
      failures++
      // A previous release may hold the mutex until its last heartbeat expires.
      if (!ready && !retried && !setupChecks && failures === 7) {
        retried = true
        start()
      }
      if (failures === (ready || setupChecks ? 6 : 12)) stop(ready
        ? "Helper stopped. Reload Hentai.tv Auto-Start to restart it."
        : "Helper unavailable. Check Windows PowerShell and port 43769, then reload the plugin.")
    }

    function heartbeat() {
      if (pending || stopped) return
      pending = true
      fetch(session, {
        method: "POST", headers: {"X-Seanime-Provider":"hentaitv"}, body: "{}", timeout: 3
      }).then(response => {
        pending = false
        if (stopped) return
        if (response.status === 202) {
          failures = 0
          if (++setupChecks === 2) ctx.toast.info("Hentai.tv · Check the WebView2 setup prompt on your Windows server.")
          if (setupChecks > 180) stop(runtimeErrors[45])
          return
        }
        const issue = runtimeErrors[response.status - 500]
        if (issue) { stop(issue); return }
        if (response.status !== 204) { failed(); return }
        failures = 0
        if (ready) return
        ready = true
        try { activate() } catch (e) {
          stopped = true
          notify(String(e).slice(0, 250))
        }
      }).catch(() => { pending = false; failed() })
    }

    function install() {
      if (typeof $os === "undefined" || $os.platform !== "windows" || $os.arch !== "amd64")
        throw new Error("Windows x64 and the system permission are required. Strict mode is unsupported.")
      const config = $filepath.toSlash($os.configDir())
      if (!/^[A-Za-z]:\/Users\/[^/\\]+\/AppData\/Roaming$/i.test(config))
        throw new Error("Only the standard Windows AppData location is supported.")
      const directory = config + "/Seanime/HentaiTV/" + version
      destination = config + "/Seanime/extensions/" + providerId + ".json"
      $os.mkdirAll(directory, 448)
      for (const name of Object.keys(files)) put(directory + "/" + name, files[name])
      start()
      ctx.setInterval(heartbeat, 2000)
      ctx.setTimeout(heartbeat, 700)
    }
    try { install() } catch (e) { notify(String(e).slice(0, 250)) }
  })
}
