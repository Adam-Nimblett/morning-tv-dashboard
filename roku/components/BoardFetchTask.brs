sub init()
    m.top.functionName = "fetchBoard"
end sub

' Runs on the task thread. The SceneGraph render thread must never touch roUrlTransfer.
sub fetchBoard()
    m.top.started = true
    url = m.top.requestUrl
    if url = invalid then url = ""
    if url = "" then url = "https://morning-board.apps.grok.bot/api/board"
    token = m.top.viewToken
    if token = invalid then token = ""

    m.top.responseCode = 0
    m.top.body = ""
    m.top.errorReason = ""

    transfer = CreateObject("roUrlTransfer")
    if transfer = invalid then
        m.top.errorReason = "no transfer"
        return
    end if

    transfer.SetCertificatesFile("common:/certs/ca-bundle.crt")
    transfer.InitClientCertificates()
    transfer.SetUrl(url)
    transfer.AddHeader("X-View-Token", token)
    transfer.AddHeader("Accept", "application/json")
    transfer.EnablePeerVerification(true)
    transfer.EnableHostVerification(true)
    transfer.SetRequest("GET")

    port = CreateObject("roMessagePort")
    if port = invalid then
        m.top.errorReason = "no port"
        return
    end if
    transfer.SetMessagePort(port)

    started = transfer.AsyncGetToString()
    if not started then
        m.top.errorReason = "request failed to start"
        return
    end if

    event = wait(20000, port)
    if type(event) = "roUrlEvent" then
        code = event.GetResponseCode()
        if code = invalid then code = 0
        m.top.responseCode = code
        reason = event.GetFailureReason()
        if reason = invalid then reason = ""
        m.top.errorReason = reason
        if code = 200 then
            payload = event.GetString()
            if payload = invalid then payload = ""
            m.top.body = payload
        end if
    else
        transfer.AsyncCancel()
        m.top.responseCode = 0
        m.top.errorReason = "timeout"
    end if
end sub
