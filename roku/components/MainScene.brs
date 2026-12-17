sub init()
    m.top.backgroundColor = "#05070B"
    m.margin = 80
    m.panelW = 570
    m.panelGap = 25
    m.panelY = 420
    m.panelHFull = 590
    m.headerH = 72
    m.scheduleRowH = 74
    m.botRowH = 112
    m.emailRowH = 86
    m.bodyH = 500
    m.panelH = m.panelHFull

    m.viewToken = trimText(readRegistry("viewToken"))
    m.tempOverride = normalizeUnit(readRegistry("tempUnit"))
    m.board = invalid
    m.hasBoard = false
    m.refreshing = false
    m.fetchPending = false
    m.fetchFailed = false
    m.failDetail = ""
    m.locked = false
    m.refreshRunning = false
    m.refreshSeconds = 0
    m.customIndex = 0
    m.customExpanded = true
    m.customCount = 0
    m.dialogLive = false
    m.activeDialog = invalid
    m.dialogKind = ""
    m.fetchTask = invalid

    setupFonts()
    cacheStatic()
    styleStatic()
    buildPanels()
    buildCustomBar()
    layoutChrome()

    m.clockTimer.observeField("fire", "onClockTick")
    m.refreshTimer.observeField("fire", "onRefreshFire")
    m.dialogArmTimer.observeField("fire", "onDialogArmed")
    m.clockTimer.control = "start"
    updateClock()

    if m.viewToken = "" then
        showLock("")
    else
        showBoard()
        fetchBoard()
    end if
    m.top.setFocus(true)
end sub

sub setupFonts()
    m.fontClock = makeFont("font:MediumSystemFont", 112)
    m.fontDate = makeFont("font:MediumBoldSystemFont", 30)
    m.fontDay = makeFont("font:MediumSystemFont", 24)
    m.fontTemp = makeFont("font:MediumSystemFont", 84)
    m.fontPlace = makeFont("font:MediumBoldSystemFont", 26)
    m.fontCond = makeFont("font:MediumSystemFont", 24)
    m.fontSync = makeFont("font:MediumSystemFont", 20)
    m.fontPanel = makeFont("font:MediumBoldSystemFont", 22)
    m.fontMeta = makeFont("font:MediumSystemFont", 20)
    m.fontTime = makeFont("font:MediumBoldSystemFont", 24)
    m.fontRow = makeFont("font:MediumSystemFont", 26)
    m.fontSub = makeFont("font:MediumSystemFont", 22)
    m.fontSmall = makeFont("font:MediumSystemFont", 18)
    m.fontLock = makeFont("font:MediumBoldSystemFont", 60)
    m.fontLockSub = makeFont("font:MediumSystemFont", 30)
    m.fontHint = makeFont("font:MediumSystemFont", 18)
end sub

function makeFont(uri as string, size as integer) as object
    font = CreateObject("roSGNode", "Font")
    font.uri = uri
    font.size = size
    return font
end function

sub cacheStatic()
    m.boardRoot = m.top.findNode("boardRoot")
    m.lockRoot = m.top.findNode("lockRoot")
    m.panelLayer = m.top.findNode("panelLayer")
    m.customBar = m.top.findNode("customBar")
    m.clockLabel = m.top.findNode("clockLabel")
    m.dateLabel = m.top.findNode("dateLabel")
    m.dayLabel = m.top.findNode("dayLabel")
    m.placeLabel = m.top.findNode("placeLabel")
    m.tempLabel = m.top.findNode("tempLabel")
    m.conditionLabel = m.top.findNode("conditionLabel")
    m.highLowLabel = m.top.findNode("highLowLabel")
    m.syncLabel = m.top.findNode("syncLabel")
    m.hintLabel = m.top.findNode("hintLabel")
    m.lockTitle = m.top.findNode("lockTitle")
    m.lockPrompt = m.top.findNode("lockPrompt")
    m.lockDetail = m.top.findNode("lockDetail")
    m.lockRule = m.top.findNode("lockRule")
    m.clockTimer = m.top.findNode("clockTimer")
    m.refreshTimer = m.top.findNode("refreshTimer")
    m.dialogArmTimer = m.top.findNode("dialogArmTimer")
end sub

sub styleStatic()
    styleLabel(m.clockLabel, m.fontClock, colorPrimary(), "left", false, 1)
    place(m.clockLabel, 80, 36, 980, 130)
    styleLabel(m.dateLabel, m.fontDate, colorSecondary(), "left", false, 1)
    place(m.dateLabel, 80, 172, 900, 40)
    styleLabel(m.dayLabel, m.fontDay, colorMuted(), "left", false, 1)
    place(m.dayLabel, 80, 218, 900, 36)

    styleLabel(m.placeLabel, m.fontPlace, colorSecondary(), "right", false, 1)
    place(m.placeLabel, 1120, 40, 720, 34)
    styleLabel(m.tempLabel, m.fontTemp, colorPrimary(), "right", false, 1)
    place(m.tempLabel, 1120, 74, 720, 100)
    styleLabel(m.conditionLabel, m.fontCond, colorSecondary(), "right", false, 1)
    place(m.conditionLabel, 1120, 178, 720, 34)
    styleLabel(m.highLowLabel, m.fontCond, colorMuted(), "right", false, 1)
    place(m.highLowLabel, 1120, 214, 720, 32)
    styleLabel(m.syncLabel, m.fontSync, colorMuted(), "right", false, 1)
    place(m.syncLabel, 1120, 252, 720, 30)

    styleLabel(m.hintLabel, m.fontHint, colorFaint(), "center", false, 1)
    place(m.hintLabel, 0, 1034, 1920, 28)
    m.hintLabel.text = "OK    Refresh        *    Options"

    styleLabel(m.lockTitle, m.fontLock, colorPrimary(), "center", false, 1)
    place(m.lockTitle, 80, 448, 1760, 80)
    m.lockTitle.text = "Morning Board"
    styleLabel(m.lockPrompt, m.fontLockSub, colorSecondary(), "center", false, 1)
    place(m.lockPrompt, 80, 540, 1760, 44)
    m.lockPrompt.text = "Press OK to enter view token"
    styleLabel(m.lockDetail, m.fontCond, colorAmber(), "center", true, 2)
    place(m.lockDetail, 160, 598, 1600, 64)
    m.lockDetail.text = ""
    place(m.lockRule, 924, 420, 72, 3)
end sub

sub styleLabel(label as object, font as object, color as string, align as string, wrap as boolean, lines as integer)
    label.font = font
    label.color = color
    label.horizAlign = align
    label.vertAlign = "center"
    label.wrap = wrap
    label.maxLines = lines
    label.lineSpacing = 0
end sub

sub place(node as object, x as integer, y as integer, w as integer, h as integer)
    node.translation = [x, y]
    node.width = w
    node.height = h
end sub

function panelX(index as integer) as integer
    return m.margin + index * (m.panelW + m.panelGap)
end function

sub buildPanels()
    m.todayPanel = buildPanel("TODAY")
    m.botsPanel = buildPanel("GROK BOTS")
    m.emailsPanel = buildPanel("EMAILS")
    m.panelLayer.appendChild(m.todayPanel.root)
    m.panelLayer.appendChild(m.botsPanel.root)
    m.panelLayer.appendChild(m.emailsPanel.root)
    m.todayPanel.root.translation = [panelX(0), m.panelY]
    m.botsPanel.root.translation = [panelX(1), m.panelY]
    m.emailsPanel.root.translation = [panelX(2), m.panelY]
    addScheduleRows(m.todayPanel, 8)
    addBotRows(m.botsPanel, 6)
    addEmailRows(m.emailsPanel, 5)
end sub

function buildPanel(title as string) as object
    root = CreateObject("roSGNode", "Group")
    border = CreateObject("roSGNode", "Rectangle")
    border.color = colorLine()
    border.blendingEnabled = true
    fill = CreateObject("roSGNode", "Rectangle")
    fill.color = colorPanel()
    fill.blendingEnabled = true
    root.appendChild(border)
    root.appendChild(fill)
    titleLabel = CreateObject("roSGNode", "Label")
    root.appendChild(titleLabel)
    styleLabel(titleLabel, m.fontPanel, colorPrimary(), "left", false, 1)
    titleLabel.text = title
    metaLabel = CreateObject("roSGNode", "Label")
    root.appendChild(metaLabel)
    styleLabel(metaLabel, m.fontMeta, colorMuted(), "right", false, 1)
    metaLabel.text = ""
    emptyLabel = CreateObject("roSGNode", "Label")
    root.appendChild(emptyLabel)
    styleLabel(emptyLabel, m.fontSub, colorMuted(), "left", false, 1)
    emptyLabel.visible = false
    emptyLabel.text = ""
    rows = CreateObject("roSGNode", "Group")
    root.appendChild(rows)
    moreLabel = CreateObject("roSGNode", "Label")
    root.appendChild(moreLabel)
    styleLabel(moreLabel, m.fontMeta, colorMuted(), "left", false, 1)
    moreLabel.visible = false
    moreLabel.text = ""
    applyRound(border, 28)
    applyRound(fill, 26)
    return {
        root: root,
        border: border,
        fill: fill,
        titleLabel: titleLabel,
        metaLabel: metaLabel,
        emptyLabel: emptyLabel,
        rows: rows,
        moreLabel: moreLabel,
        rowItems: []
    }
end function

sub applyRound(rect as object, radius as integer)
    if rect = invalid then return
    if rect.hasField("cornerRadius") then rect.cornerRadius = radius
end sub

sub addScheduleRows(panel as object, count as integer)
    for i = 0 to count - 1
        group = CreateObject("roSGNode", "Group")
        group.visible = false
        rule = makeRule(group)
        timeLabel = makeRowLabel(group, m.fontTime, colorMuted(), "left", false, 1)
        dot = makeDot(group)
        titleLabel = makeRowLabel(group, m.fontRow, colorPrimary(), "left", true, 2)
        tagLabel = makeRowLabel(group, m.fontSmall, colorMuted(), "left", false, 1)
        tagLabel.visible = false
        panel.rows.appendChild(group)
        panel.rowItems.Push({
            group: group,
            rule: rule,
            timeLabel: timeLabel,
            dot: dot,
            titleLabel: titleLabel,
            tagLabel: tagLabel
        })
    end for
end sub

sub addBotRows(panel as object, count as integer)
    for i = 0 to count - 1
        group = CreateObject("roSGNode", "Group")
        group.visible = false
        rule = makeRule(group)
        dot = makeDot(group)
        nameLabel = makeRowLabel(group, m.fontRow, colorPrimary(), "left", false, 1)
        needsLabel = makeRowLabel(group, m.fontMeta, colorAmber(), "right", false, 1)
        needsLabel.visible = false
        summaryLabel = makeRowLabel(group, m.fontSub, colorSecondary(), "left", true, 2)
        panel.rows.appendChild(group)
        panel.rowItems.Push({
            group: group,
            rule: rule,
            dot: dot,
            nameLabel: nameLabel,
            needsLabel: needsLabel,
            summaryLabel: summaryLabel
        })
    end for
end sub

sub addEmailRows(panel as object, count as integer)
    for i = 0 to count - 1
        group = CreateObject("roSGNode", "Group")
        group.visible = false
        rule = makeRule(group)
        senderLabel = makeRowLabel(group, m.fontRow, colorPrimary(), "left", false, 1)
        sourceLabel = makeRowLabel(group, m.fontMeta, colorMuted(), "right", false, 1)
        subjectLabel = makeRowLabel(group, m.fontSub, colorSecondary(), "left", true, 2)
        panel.rows.appendChild(group)
        panel.rowItems.Push({
            group: group,
            rule: rule,
            senderLabel: senderLabel,
            sourceLabel: sourceLabel,
            subjectLabel: subjectLabel
        })
    end for
end sub

function makeRule(parent as object) as object
    rule = CreateObject("roSGNode", "Rectangle")
    rule.color = colorRule()
    rule.blendingEnabled = true
    rule.height = 1
    parent.appendChild(rule)
    return rule
end function

function makeDot(parent as object) as object
    dot = CreateObject("roSGNode", "Poster")
    dot.uri = "pkg:/images/dot_amber.png"
    dot.width = 14
    dot.height = 14
    dot.loadDisplayMode = "scaleToFit"
    dot.visible = false
    parent.appendChild(dot)
    return dot
end function

function makeRowLabel(parent as object, font as object, color as string, align as string, wrap as boolean, lines as integer) as object
    label = CreateObject("roSGNode", "Label")
    styleLabel(label, font, color, align, wrap, lines)
    label.text = ""
    parent.appendChild(label)
    return label
end function

sub buildCustomBar()
    border = CreateObject("roSGNode", "Rectangle")
    border.color = colorLine()
    border.blendingEnabled = true
    fill = CreateObject("roSGNode", "Rectangle")
    fill.color = colorPanel()
    fill.blendingEnabled = true
    applyRound(border, 24)
    applyRound(fill, 22)
    m.customBar.appendChild(border)
    m.customBar.appendChild(fill)
    titleLabel = CreateObject("roSGNode", "Label")
    m.customBar.appendChild(titleLabel)
    styleLabel(titleLabel, m.fontPanel, colorPrimary(), "left", false, 1)
    indexLabel = CreateObject("roSGNode", "Label")
    m.customBar.appendChild(indexLabel)
    styleLabel(indexLabel, m.fontMeta, colorMuted(), "right", false, 1)
    subtitleLabel = CreateObject("roSGNode", "Label")
    m.customBar.appendChild(subtitleLabel)
    styleLabel(subtitleLabel, m.fontSub, colorSecondary(), "left", false, 1)
    items = []
    for i = 0 to 1
        dot = makeDot(m.customBar)
        label = CreateObject("roSGNode", "Label")
        m.customBar.appendChild(label)
        styleLabel(label, m.fontSub, colorSecondary(), "left", false, 1)
        items.Push({ dot: dot, label: label })
    end for
    m.customBorder = border
    m.customFill = fill
    m.customTitle = titleLabel
    m.customIndexLabel = indexLabel
    m.customSubtitle = subtitleLabel
    m.customItems = items
end sub

sub layoutChrome()
    barVisible = false
    if m.customCount > 0 then barVisible = true
    panelH = m.panelHFull
    if barVisible then
        barH = 104
        if m.customExpanded = true then barH = 176
        barY = 1080 - 24 - barH
        panelH = barY - 16 - m.panelY
        if panelH < 280 then panelH = 280
        m.customBar.visible = true
        m.customBar.translation = [m.margin, barY]
        barW = 1920 - (m.margin * 2)
        place(m.customBorder, 0, 0, barW, barH)
        place(m.customFill, 2, 2, barW - 4, barH - 4)
        place(m.customTitle, 28, 16, barW - 560, 34)
        place(m.customIndexLabel, barW - 520, 16, 492, 34)
        place(m.customSubtitle, 28, 50, barW - 56, 30)
        for i = 0 to m.customItems.Count() - 1
            item = m.customItems[i]
            y = 90 + (i * 36)
            item.dot.translation = [28, y + 8]
            place(item.label, 52, y, barW - 84, 32)
            showItems = false
            if m.customExpanded = true then showItems = true
            item.label.visible = showItems
            if not showItems then item.dot.visible = false
        end for
        m.hintLabel.visible = false
    else
        m.customBar.visible = false
        if m.hasBoard then
            m.hintLabel.visible = true
        else
            m.hintLabel.visible = false
        end if
    end if
    m.panelH = panelH
    m.bodyH = panelH - m.headerH - 16
    if m.bodyH < 80 then m.bodyH = 80
    sizePanel(m.todayPanel, 0)
    sizePanel(m.botsPanel, 1)
    sizePanel(m.emailsPanel, 2)
    if m.hasBoard then
        m.panelLayer.visible = true
    else
        m.panelLayer.visible = false
    end if
end sub

sub sizePanel(panel as object, index as integer)
    panel.root.translation = [panelX(index), m.panelY]
    place(panel.border, 0, 0, m.panelW, m.panelH)
    place(panel.fill, 2, 2, m.panelW - 4, m.panelH - 4)
    place(panel.titleLabel, 28, 18, 320, 36)
    place(panel.metaLabel, m.panelW - 250, 18, 214, 36)
    place(panel.emptyLabel, 28, m.headerH + 8, m.panelW - 56, 40)
    panel.rows.translation = [0, m.headerH]
    panel.rows.clippingRect = [0, 0, m.panelW, m.bodyH]
end sub

sub onClockTick()
    updateClock()
end sub

sub updateClock()
    dt = localNow()
    parts = formatClock(dt)
    m.clockLabel.text = parts.hm + " " + parts.period
    m.dateLabel.text = formatLongDate(dt)
end sub

sub onRefreshFire()
    if m.refreshRunning <> true then return
    if m.locked then return
    if m.top.dialog <> invalid then return
    fetchBoard()
end sub

sub fetchBoard()
    if m.fetchPending = true then return
    if m.viewToken = "" then
        stopRefreshLoop()
        showLock("")
        return
    end if
    if m.fetchTask <> invalid then
        m.fetchTask.unobserveField("state")
        if m.fetchTask.state = "run" then m.fetchTask.control = "STOP"
    end if
    task = CreateObject("roSGNode", "BoardFetchTask")
    task.requestUrl = "https://morning-board.apps.grok.bot/api/board"
    task.viewToken = m.viewToken
    task.observeField("state", "onFetchState")
    m.fetchTask = task
    m.fetchPending = true
    m.refreshing = true
    m.fetchFailed = false
    m.failDetail = ""
    showBoard()
    updateSyncLabel()
    seconds = m.refreshSeconds
    if seconds <> 60 and seconds <> 300 and seconds <> 900 then seconds = 300
    ensureRefreshLoop(seconds)
    task.control = "RUN"
end sub

sub onFetchState()
    if m.fetchPending <> true then return
    task = m.fetchTask
    if task = invalid then return
    if task.state <> "stop" then return
    if task.started <> true then return
    m.fetchPending = false
    m.refreshing = false
    handleFetchResult()
end sub

sub handleFetchResult()
    task = m.fetchTask
    if task = invalid then return
    code = task.responseCode
    reason = task.errorReason
    if reason = invalid then reason = ""
    if code <> 200 then
        print "MorningBoard fetch " + Str(code).Trim()
        if reason <> "" then print "MorningBoard fetch detail " + reason
    end if
    if code = 401 then
        m.viewToken = ""
        deleteRegistry("viewToken")
        m.board = invalid
        m.hasBoard = false
        m.customCount = 0
        stopRefreshLoop()
        layoutChrome()
        showLock("That view token was not accepted.")
        return
    end if
    if code <> 200 then
        m.fetchFailed = true
        if code = 429 then
            m.failDetail = "Try again shortly"
        else if code = 503 then
            m.failDetail = "Board unavailable"
        else
            m.failDetail = "Couldn't refresh"
        end if
        showBoard()
        updateSyncLabel()
        return
    end if
    parsed = invalid
    if task.body <> "" then parsed = ParseJson(task.body)
    if parsed = invalid then
        noteSoftFailure()
        return
    end if
    if type(parsed) <> "roAssociativeArray" then
        noteSoftFailure()
        return
    end if
    if not parsed.DoesExist("weather") then
        noteSoftFailure()
        return
    end if
    m.board = parsed
    m.hasBoard = true
    m.fetchFailed = false
    m.failDetail = ""
    ensureRefreshLoop(refreshSecondsOf(m.board))
    renderBoard()
    showBoard()
end sub

sub noteSoftFailure()
    m.fetchFailed = true
    m.failDetail = "Couldn't refresh"
    showBoard()
    updateSyncLabel()
end sub

sub ensureRefreshLoop(seconds as integer)
    if seconds <> 60 and seconds <> 300 and seconds <> 900 then seconds = 300
    m.refreshSeconds = seconds
    m.refreshTimer.duration = seconds
    m.refreshTimer.control = "stop"
    m.refreshTimer.control = "start"
    m.refreshRunning = true
end sub

sub stopRefreshLoop()
    m.refreshRunning = false
    if m.refreshTimer <> invalid then m.refreshTimer.control = "stop"
end sub

sub showLock(detail as string)
    m.locked = true
    m.boardRoot.visible = false
    m.lockRoot.visible = true
    if detail = invalid then detail = ""
    m.lockDetail.text = detail
    m.lockPrompt.text = "Press OK to enter view token"
    m.top.setFocus(true)
end sub

sub showBoard()
    m.locked = false
    m.lockRoot.visible = false
    m.boardRoot.visible = true
end sub

sub updateSyncLabel()
    if m.refreshing then
        m.syncLabel.text = "Refreshing..."
        return
    end if
    if m.fetchFailed then
        if m.failDetail <> "" then
            m.syncLabel.text = m.failDetail
        else
            m.syncLabel.text = "Couldn't refresh"
        end if
        return
    end if
    text = ""
    if m.board <> invalid then
        text = formatUpdated(aaGet(m.board, "lastSyncedAt"))
        if asBool(aaGet(m.board, "isSample")) then
            if text <> "" then
                text = text + dotSep() + "Sample"
            else
                text = "Sample data"
            end if
        end if
    end if
    if text = "" then text = "Not synced yet"
    m.syncLabel.text = text
end sub

sub renderBoard()
    widgets = visibleCustom()
    m.customCount = widgets.Count()
    if m.customCount = 0 then
        m.customIndex = 0
    else if m.customIndex >= m.customCount then
        m.customIndex = 0
    else if m.customIndex < 0 then
        m.customIndex = 0
    end if
    layoutChrome()
    renderHeader()
    renderToday()
    renderBots()
    renderEmails()
    renderCustom()
    updateSyncLabel()
end sub

sub renderHeader()
    day = aaGet(m.board, "dayType")
    name = asString(aaGet(day, "name"))
    mode = asString(aaGet(day, "mode"))
    if name <> "" and mode <> "" then
        m.dayLabel.text = name + dotSep() + mode
    else if name <> "" then
        m.dayLabel.text = name
    else
        m.dayLabel.text = mode
    end if

    weather = aaGet(m.board, "weather")
    unit = currentUnit()
    place = asString(aaGet(weather, "location"))
    m.placeLabel.text = place
    m.tempLabel.text = formatDegrees(aaGet(weather, "tempC"), unit)
    m.conditionLabel.text = asString(aaGet(weather, "condition"))
    high = displayNumber(aaGet(weather, "highC"), unit)
    low = displayNumber(aaGet(weather, "lowC"), unit)
    bits = []
    if high <> "" then bits.Push("H " + high + degreeMark())
    if low <> "" then bits.Push("L " + low + degreeMark())
    m.highLowLabel.text = joinBits(bits, dotSep())
end sub

sub renderToday()
    panel = m.todayPanel
    items = asArray(aaGet(m.board, "schedule"))
    usable = []
    for i = 0 to items.Count() - 1
        item = items[i]
        if type(item) = "roAssociativeArray" then
            title = asString(aaGet(item, "title"))
            timeText = asString(aaGet(item, "time"))
            if title <> "" or timeText <> "" then usable.Push(item)
        end if
    end for
    total = usable.Count()
    shown = slotsFor(m.bodyH, m.scheduleRowH, total, panel.rowItems.Count())
    if total = 0 then
        panel.emptyLabel.text = "No events today"
        panel.emptyLabel.visible = true
        panel.metaLabel.text = ""
    else
        panel.emptyLabel.visible = false
        panel.metaLabel.text = countPhrase(total, "event", "events")
    end if
    panel.metaLabel.color = colorMuted()
    innerW = m.panelW - 56
    for i = 0 to panel.rowItems.Count() - 1
        row = panel.rowItems[i]
        if i < shown then
            item = usable[i]
            optional = isOptional(aaGet(item, "flag"))
            blocked = isHardBlock(aaGet(item, "flag"))
            row.group.visible = true
            row.group.translation = [0, i * m.scheduleRowH]
            place(row.rule, 28, 0, innerW, 1)
            place(row.timeLabel, 28, 8, 112, 58)
            row.timeLabel.text = asString(aaGet(item, "time"))
            row.dot.translation = [148, 30]
            row.dot.visible = blocked
            titleX = 172
            titleW = m.panelW - titleX - 24
            if optional then
                place(row.titleLabel, titleX, 6, titleW, 32)
                row.titleLabel.maxLines = 1
                place(row.tagLabel, titleX, 38, titleW, 26)
                row.tagLabel.text = "Optional"
                row.tagLabel.visible = true
                row.timeLabel.color = colorMuted()
                row.titleLabel.color = colorMuted()
            else
                place(row.titleLabel, titleX, 8, titleW, 58)
                row.titleLabel.maxLines = 2
                row.tagLabel.visible = false
                row.tagLabel.text = ""
                row.timeLabel.color = colorMuted()
                row.titleLabel.color = colorPrimary()
            end if
            row.titleLabel.text = asString(aaGet(item, "title"))
        else
            row.group.visible = false
        end if
    end for
    showMore(panel, total, shown, m.scheduleRowH)
end sub

sub renderBots()
    panel = m.botsPanel
    items = asArray(aaGet(m.board, "botUpdates"))
    usable = []
    needs = 0
    for i = 0 to items.Count() - 1
        item = items[i]
        if type(item) = "roAssociativeArray" then
            name = asString(aaGet(item, "bot"))
            summary = asString(aaGet(item, "summary"))
            if name <> "" or summary <> "" then
                usable.Push(item)
                if asBool(aaGet(item, "needsAttention")) then needs = needs + 1
            end if
        end if
    end for
    total = usable.Count()
    shown = slotsFor(m.bodyH, m.botRowH, total, panel.rowItems.Count())
    if total = 0 then
        panel.emptyLabel.text = "No updates"
        panel.emptyLabel.visible = true
        panel.metaLabel.text = ""
        panel.metaLabel.color = colorMuted()
    else
        panel.emptyLabel.visible = false
        if needs > 0 then
            if needs = 1 then
                panel.metaLabel.text = "1 needs OK"
            else
                panel.metaLabel.text = Str(needs).Trim() + " need OK"
            end if
            panel.metaLabel.color = colorAmber()
        else
            panel.metaLabel.text = "All clear"
            panel.metaLabel.color = colorMuted()
        end if
    end if
    innerW = m.panelW - 56
    for i = 0 to panel.rowItems.Count() - 1
        row = panel.rowItems[i]
        if i < shown then
            item = usable[i]
            attention = asBool(aaGet(item, "needsAttention"))
            row.group.visible = true
            row.group.translation = [0, i * m.botRowH]
            place(row.rule, 28, 0, innerW, 1)
            row.dot.translation = [28, 18]
            row.dot.visible = attention
            nameX = 52
            if not attention then nameX = 28
            place(row.nameLabel, nameX, 8, 300, 34)
            row.nameLabel.text = asString(aaGet(item, "bot"))
            place(row.needsLabel, m.panelW - 210, 8, 178, 34)
            if attention then
                status = asString(aaGet(item, "statusLabel"))
                if status = "" then status = "Needs OK"
                row.needsLabel.text = status
                row.needsLabel.visible = true
            else
                row.needsLabel.text = ""
                row.needsLabel.visible = false
            end if
            place(row.summaryLabel, 28, 44, innerW, 62)
            row.summaryLabel.text = asString(aaGet(item, "summary"))
        else
            row.group.visible = false
        end if
    end for
    showMore(panel, total, shown, m.botRowH)
end sub

sub renderEmails()
    panel = m.emailsPanel
    items = asArray(aaGet(m.board, "flaggedEmails"))
    usable = []
    for i = 0 to items.Count() - 1
        item = items[i]
        if type(item) = "roAssociativeArray" then
            sender = asString(aaGet(item, "sender"))
            subject = asString(aaGet(item, "subject"))
            if sender <> "" or subject <> "" then usable.Push(item)
        end if
    end for
    total = usable.Count()
    shown = slotsFor(m.bodyH, m.emailRowH, total, panel.rowItems.Count())
    if shown > 5 then shown = 5
    if total = 0 then
        panel.emptyLabel.text = "All clear"
        panel.emptyLabel.visible = true
        panel.metaLabel.text = ""
    else
        panel.emptyLabel.visible = false
        panel.metaLabel.text = countPhrase(total, "email", "emails")
    end if
    panel.metaLabel.color = colorMuted()
    innerW = m.panelW - 56
    for i = 0 to panel.rowItems.Count() - 1
        row = panel.rowItems[i]
        if i < shown then
            item = usable[i]
            row.group.visible = true
            row.group.translation = [0, i * m.emailRowH]
            place(row.rule, 28, 0, innerW, 1)
            place(row.senderLabel, 28, 6, 330, 32)
            row.senderLabel.text = asString(aaGet(item, "sender"))
            place(row.sourceLabel, m.panelW - 180, 6, 148, 32)
            row.sourceLabel.text = asString(aaGet(item, "source"))
            place(row.subjectLabel, 28, 38, innerW, 44)
            row.subjectLabel.text = asString(aaGet(item, "subject"))
        else
            row.group.visible = false
        end if
    end for
    showMore(panel, total, shown, m.emailRowH)
end sub

sub showMore(panel as object, total as integer, shown as integer, rowH as integer)
    extra = total - shown
    if extra > 0 then
        panel.moreLabel.visible = true
        panel.moreLabel.text = "+" + Str(extra).Trim() + " more"
        place(panel.moreLabel, 28, m.headerH + (shown * rowH), m.panelW - 56, 30)
    else
        panel.moreLabel.visible = false
        panel.moreLabel.text = ""
    end if
end sub

sub renderCustom()
    widgets = visibleCustom()
    m.customCount = widgets.Count()
    if m.customCount = 0 then
        m.customBar.visible = false
        return
    end if
    if m.customIndex < 0 then m.customIndex = 0
    if m.customIndex >= m.customCount then m.customIndex = 0
    widget = widgets[m.customIndex]
    title = asString(aaGet(widget, "title"))
    if title = "" then title = "Widget"
    m.customTitle.text = title
    subtitle = asString(aaGet(widget, "subtitle"))
    m.customSubtitle.text = subtitle
    items = asArray(aaGet(widget, "items"))
    nav = "Left  /  Right"
    if m.customCount > 1 then
        nav = Str(m.customIndex + 1).Trim() + " / " + Str(m.customCount).Trim() + "    " + nav
    end if
    itemCount = items.Count()
    if m.customExpanded = true and itemCount > m.customItems.Count() then
        extraItems = itemCount - m.customItems.Count()
        nav = nav + "    +" + Str(extraItems).Trim() + " more"
    end if
    m.customIndexLabel.text = nav
    for i = 0 to m.customItems.Count() - 1
        slot = m.customItems[i]
        if m.customExpanded = true and i < items.Count() then
            item = items[i]
            line = widgetLine(item)
            slot.label.text = line
            slot.label.visible = true
            attention = false
            if type(item) = "roAssociativeArray" then
                attention = asBool(aaGet(item, "needsAttention"))
            end if
            slot.dot.visible = attention
            if line = "" then
                slot.label.visible = false
                slot.dot.visible = false
            end if
        else
            slot.label.text = ""
            slot.label.visible = false
            slot.dot.visible = false
        end if
    end for
end sub

sub nudgeCustom(direction as integer)
    if m.customCount <= 0 then return
    if m.customCount = 1 then
        if m.customExpanded = true then
            m.customExpanded = false
        else
            m.customExpanded = true
        end if
    else
        m.customIndex = m.customIndex + direction
        if m.customIndex < 0 then m.customIndex = m.customCount - 1
        if m.customIndex >= m.customCount then m.customIndex = 0
        m.customExpanded = true
    end if
    layoutChrome()
    renderToday()
    renderBots()
    renderEmails()
    renderCustom()
end sub

function onKeyEvent(key as string, press as boolean) as boolean
    if not press then return false
    if m.top.dialog <> invalid then
        if key = "back" then
            dismissDialog()
            return true
        end if
        return false
    end if
    if key = "OK" then
        if m.locked or m.viewToken = "" then
            openKeyboard()
        else
            fetchBoard()
        end if
        return true
    else if key = "replay" then
        if m.viewToken <> "" then fetchBoard()
        return true
    else if key = "options" then
        openOptions()
        return true
    else if key = "left" then
        if m.customCount > 0 and not m.locked then
            nudgeCustom(-1)
            return true
        end if
    else if key = "right" then
        if m.customCount > 0 and not m.locked then
            nudgeCustom(1)
            return true
        end if
    end if
    return false
end function

sub openOptions()
    dialog = CreateObject("roSGNode", "Dialog")
    dialog.title = "Morning Board"
    dialog.message = ["Board options"]
    unitButton = "Switch " + degreeMark() + "C / " + degreeMark() + "F"
    dialog.buttons = ["Refresh now", unitButton, "Change view token", "Clear saved token", "Cancel"]
    presentDialog(dialog, "options")
end sub

sub openKeyboard()
    dialog = CreateObject("roSGNode", "KeyboardDialog")
    dialog.title = "View token"
    dialog.buttons = ["Save", "Cancel"]
    box = dialog.textEditBox
    if box <> invalid then
        box.hintText = "View token"
        box.maxTextLength = 512
        box.secureMode = false
    end if
    presentDialog(dialog, "keyboard")
end sub

sub presentDialog(dialog as object, kind as string)
    dismissDialog()
    m.dialogKind = kind
    m.activeDialog = dialog
    m.dialogLive = false
    dialog.observeField("buttonSelected", "onDialogButton")
    dialog.buttonSelected = -1
    m.top.dialog = dialog
    if m.dialogArmTimer <> invalid then
        m.dialogArmTimer.control = "stop"
        m.dialogArmTimer.control = "start"
    end if
end sub

sub onDialogArmed()
    if m.activeDialog <> invalid then m.dialogLive = true
end sub

sub onDialogButton()
    dialog = m.activeDialog
    if dialog = invalid then return
    index = dialog.buttonSelected
    if m.dialogLive <> true then
        if index <> invalid then
            if index >= 0 then dialog.buttonSelected = -1
        end if
        return
    end if
    if index = invalid then return
    if index < 0 then return
    kind = m.dialogKind
    typed = ""
    if kind = "keyboard" then
        box = dialog.textEditBox
        if box <> invalid then
            value = box.text
            if value <> invalid then typed = value
        end if
        if typed = "" then
            if dialog.hasField("text") then
                value = dialog.text
                if value <> invalid then typed = value
            end if
        end if
    end if
    dismissDialog()
    if kind = "keyboard" then
        handleKeyboard(index, typed)
    else if kind = "options" then
        handleOption(index)
    end if
end sub

sub dismissDialog()
    dialog = m.activeDialog
    m.dialogLive = false
    m.activeDialog = invalid
    m.dialogKind = ""
    if dialog <> invalid then dialog.unobserveField("buttonSelected")
    m.top.dialog = invalid
    if m.dialogArmTimer <> invalid then m.dialogArmTimer.control = "stop"
    m.top.setFocus(true)
end sub

sub handleOption(index as integer)
    if index = 0 then
        fetchBoard()
    else if index = 1 then
        toggleUnit()
    else if index = 2 then
        openKeyboard()
    else if index = 3 then
        clearSavedToken()
    end if
end sub

sub handleKeyboard(index as integer, typed as string)
    if index <> 0 then return
    token = trimText(typed)
    if token = "" then
        if m.viewToken = "" then showLock("Enter a view token to continue.")
        return
    end if
    if m.fetchTask <> invalid then
        m.fetchTask.unobserveField("state")
        if m.fetchTask.state = "run" then m.fetchTask.control = "STOP"
    end if
    m.fetchPending = false
    m.viewToken = token
    writeRegistry("viewToken", token)
    fetchBoard()
end sub

sub toggleUnit()
    if currentUnit() = "f" then
        m.tempOverride = "c"
    else
        m.tempOverride = "f"
    end if
    writeRegistry("tempUnit", m.tempOverride)
    if m.hasBoard then renderBoard()
end sub

sub clearSavedToken()
    if m.fetchTask <> invalid then
        m.fetchTask.unobserveField("state")
        if m.fetchTask.state = "run" then m.fetchTask.control = "STOP"
    end if
    m.fetchPending = false
    m.viewToken = ""
    deleteRegistry("viewToken")
    m.board = invalid
    m.hasBoard = false
    m.customCount = 0
    m.fetchPending = false
    m.refreshing = false
    stopRefreshLoop()
    layoutChrome()
    showLock("Saved token cleared.")
end sub
