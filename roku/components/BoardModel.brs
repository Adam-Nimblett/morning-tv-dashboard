function colorPrimary() as string
    return "0xF8FAFCFF"
end function

function colorSecondary() as string
    return "0xDCE6F5FF"
end function

function colorMuted() as string
    return "0xDCE6F5B0"
end function

function colorFaint() as string
    return "0xDCE6F566"
end function

function colorAmber() as string
    return "0xF59E0BFF"
end function

function colorPanel() as string
    return "0x0B101AD9"
end function

function colorLine() as string
    return "0xFFFFFF26"
end function

function colorRule() as string
    return "0xFFFFFF1A"
end function

function colorFocus() as string
    return "0xF8FAFC33"
end function

function dotSep() as string
    return "  " + Chr(183) + "  "
end function

function degreeMark() as string
    return Chr(176)
end function

function registrySection() as object
    return CreateObject("roRegistrySection", "MorningBoard")
end function

function readRegistry(key as string) as string
    section = registrySection()
    if section = invalid then return ""
    if not section.Exists(key) then return ""
    value = section.Read(key)
    if value = invalid then return ""
    return value
end function

sub writeRegistry(key as string, value as string)
    section = registrySection()
    if section = invalid then return
    section.Write(key, value)
    section.Flush()
end sub

sub deleteRegistry(key as string)
    section = registrySection()
    if section = invalid then return
    if section.Exists(key) then
        section.Delete(key)
        section.Flush()
    end if
end sub

function loadSeenMap() as object
    seen = {}
    raw = readRegistry("seen")
    if raw = "" then return seen
    parts = raw.Split(Chr(10))
    for i = 0 to parts.Count() - 1
        key = asString(parts[i])
        if key <> "" then seen[key] = true
    end for
    return seen
end function

function isSeen(key as string) as boolean
    if m.seenMap = invalid then m.seenMap = loadSeenMap()
    if key = "" then return false
    return m.seenMap.DoesExist(key)
end function

sub markSeen(key as string)
    if key = "" then return
    if m.seenMap = invalid then m.seenMap = loadSeenMap()
    if m.seenMap.DoesExist(key) then return
    m.seenMap[key] = true
    raw = readRegistry("seen")
    parts = []
    if raw <> "" then parts = raw.Split(Chr(10))
    kept = key
    count = 1
    for i = 0 to parts.Count() - 1
        item = asString(parts[i])
        if item <> "" and item <> key and count < 40 then
            kept = kept + Chr(10) + item
            count = count + 1
        end if
    end for
    writeRegistry("seen", kept)
end sub

function seenKey(prefix as string, parts as object) as string
    out = prefix
    for i = 0 to parts.Count() - 1
        piece = asString(parts[i])
        piece = piece.Replace(Chr(10), " ")
        out = out + "|" + piece
    end for
    if Len(out) > 140 then out = Left(out, 140)
    return out
end function

function eventSeenKey(item as object) as string
    return seenKey("event", [asString(aaGet(item, "time")), asString(aaGet(item, "title")), asString(aaGet(item, "endTime")), asString(aaGet(item, "flag")), asString(aaGet(item, "notes"))])
end function

function botSeenKey(item as object) as string
    return seenKey("bot", [LCase(trimText(aaGet(item, "bot"))), asString(aaGet(item, "timestamp"))])
end function

function widgetSeenKey(id as string, item as object) as string
    return seenKey("widget", [id, asString(aaGet(item, "label")), asString(aaGet(item, "value")), asString(aaGet(item, "detail"))])
end function

function aaGet(source as dynamic, key as string) as dynamic
    if source = invalid then return invalid
    if type(source) <> "roAssociativeArray" then return invalid
    return source.Lookup(key)
end function

function asString(value as dynamic) as string
    if value = invalid then return ""
    kind = type(value)
    if kind = "String" or kind = "roString" then return value
    if kind = "Integer" or kind = "roInt" or kind = "LongInteger" then return Str(value).Trim()
    if kind = "Float" or kind = "roFloat" or kind = "Double" or kind = "roDouble" then return Str(value).Trim()
    if kind = "Boolean" or kind = "roBoolean" then
        if value then return "true"
        return "false"
    end if
    return ""
end function

function asBool(value as dynamic) as boolean
    if value = invalid then return false
    kind = type(value)
    if kind = "Boolean" or kind = "roBoolean" then return value
    if kind = "Integer" or kind = "roInt" or kind = "LongInteger" then return value <> 0
    if kind = "String" or kind = "roString" then
        text = LCase(value)
        if text = "true" or text = "t" or text = "1" then return true
        return false
    end if
    return false
end function

function toInt(value as dynamic) as integer
    if value = invalid then return 0
    kind = type(value)
    if kind = "Integer" or kind = "roInt" or kind = "LongInteger" then return value
    if kind = "Float" or kind = "roFloat" or kind = "Double" or kind = "roDouble" then return Int(value)
    if kind = "String" or kind = "roString" then return Int(Val(value))
    return 0
end function

function toFloat(value as dynamic) as float
    if value = invalid then return 0.0
    kind = type(value)
    if kind = "Float" or kind = "roFloat" or kind = "Double" or kind = "roDouble" then return value
    if kind = "Integer" or kind = "roInt" or kind = "LongInteger" then return value
    if kind = "String" or kind = "roString" then return Val(value)
    return 0.0
end function

function asArray(value as dynamic) as object
    if value = invalid then return []
    if type(value) = "roArray" then return value
    return []
end function

function trimText(value as dynamic) as string
    text = asString(value)
    if text = "" then return ""
    start = 1
    finish = Len(text)
    while start <= finish
        ch = Mid(text, start, 1)
        if ch <> " " and ch <> Chr(10) and ch <> Chr(13) and ch <> Chr(9) then exit while
        start = start + 1
    end while
    while finish >= start
        ch = Mid(text, finish, 1)
        if ch <> " " and ch <> Chr(10) and ch <> Chr(13) and ch <> Chr(9) then exit while
        finish = finish - 1
    end while
    if finish < start then return ""
    return Mid(text, start, finish - start + 1)
end function

function normalizeUnit(value as dynamic) as string
    text = LCase(trimText(value))
    if text = "f" then return "f"
    if text = "c" then return "c"
    return ""
end function

function currentUnit() as string
    if m.tempOverride = "f" then return "f"
    if m.tempOverride = "c" then return "c"
    if m.board <> invalid then
        settings = aaGet(m.board, "settings")
        unit = normalizeUnit(aaGet(settings, "tempUnit"))
        if unit = "f" then return "f"
        if unit = "c" then return "c"
    end if
    return "c"
end function

function roundToInt(value as float) as integer
    if value >= 0.0 then return Int(value + 0.5)
    return Int(value - 0.5)
end function

function displayNumber(celsius as dynamic, unit as string) as string
    if celsius = invalid then return ""
    amount = toFloat(celsius)
    if unit = "f" then amount = (amount * 9.0 / 5.0) + 32.0
    return Str(roundToInt(amount)).Trim()
end function

function formatDegrees(celsius as dynamic, unit as string) as string
    number = displayNumber(celsius, unit)
    if number = "" then return "--"
    letter = "C"
    if unit = "f" then letter = "F"
    return number + degreeMark() + letter
end function

function isHardBlock(flag as dynamic) as boolean
    text = LCase(asString(flag))
    if text = "hard-block" then return true
    if text = "hard_block" then return true
    return false
end function

function isOptional(flag as dynamic) as boolean
    if LCase(asString(flag)) = "optional" then return true
    return false
end function

function joinBits(parts as object, sep as string) as string
    if parts = invalid then return ""
    out = ""
    count = parts.Count()
    for i = 0 to count - 1
        piece = asString(parts[i])
        if piece <> "" then
            if out <> "" then out = out + sep
            out = out + piece
        end if
    end for
    return out
end function

function countPhrase(total as integer, singular as string, plural as string) as string
    if total = 1 then return "1 " + singular
    return Str(total).Trim() + " " + plural
end function

function pad2(value as integer) as string
    if value < 0 then value = 0
    text = Str(value).Trim()
    if value < 10 then return "0" + text
    return text
end function

function epochSeconds(year as integer, month as integer, day as integer, hour as integer, minute as integer, second as integer) as integer
    y = year
    mo = month
    if mo <= 2 then
        y = y - 1
        mo = mo + 12
    end if
    era = Int(y / 400)
    yoe = y - era * 400
    doy = Int((153 * (mo - 3) + 2) / 5) + day - 1
    doe = yoe * 365 + Int(yoe / 4) - Int(yoe / 100) + doy
    days = era * 146097 + doe - 719468
    return days * 86400 + hour * 3600 + minute * 60 + second
end function

function parseIsoSeconds(value as dynamic) as integer
    text = asString(value)
    if Len(text) < 19 then return -1
    if Mid(text, 5, 1) <> "-" then return -1
    if Mid(text, 8, 1) <> "-" then return -1
    marker = Mid(text, 11, 1)
    if marker <> "T" then
        if marker <> "t" then return -1
    end if
    if Mid(text, 14, 1) <> ":" then return -1
    if Mid(text, 17, 1) <> ":" then return -1
    year = toInt(Mid(text, 1, 4))
    month = toInt(Mid(text, 6, 2))
    day = toInt(Mid(text, 9, 2))
    hour = toInt(Mid(text, 12, 2))
    minute = toInt(Mid(text, 15, 2))
    second = toInt(Mid(text, 18, 2))
    if month < 1 then return -1
    if month > 12 then return -1
    if day < 1 then return -1
    if day > 31 then return -1
    if hour < 0 then return -1
    if hour > 23 then return -1
    if minute < 0 then return -1
    if minute > 59 then return -1
    if second < 0 then return -1
    if second > 60 then return -1
    offsetMin = 0
    rest = ""
    if Len(text) > 19 then rest = Mid(text, 20)
    tzPos = 0
    sign = 1
    i = 1
    while i <= Len(rest)
        ch = Mid(rest, i, 1)
        if ch = "Z" or ch = "z" then
            tzPos = 0
            exit while
        else if ch = "+" or ch = "-" then
            if ch = "-" then sign = -1
            tzPos = i
            exit while
        end if
        i = i + 1
    end while
    if tzPos > 0 then
        hh = toInt(Mid(rest, tzPos + 1, 2))
        mm = 0
        if Len(rest) >= tzPos + 4 then
            if Mid(rest, tzPos + 3, 1) = ":" then
                mm = toInt(Mid(rest, tzPos + 4, 2))
            else
                mm = toInt(Mid(rest, tzPos + 3, 2))
            end if
        end if
        offsetMin = sign * (hh * 60 + mm)
    end if
    return epochSeconds(year, month, day, hour, minute, second) - (offsetMin * 60)
end function

function parseIso(value as dynamic) as object
    utc = parseIsoSeconds(value)
    if utc < 0 then return invalid
    dt = CreateObject("roDateTime")
    if dt = invalid then return invalid
    dt.FromSeconds(utc)
    dt.ToLocalTime()
    return dt
end function

function formatClock(dt as object) as object
    hours = dt.GetHours()
    minutes = dt.GetMinutes()
    period = "AM"
    h = hours
    if hours >= 12 then
        period = "PM"
        h = hours - 12
    end if
    if h = 0 then h = 12
    hm = Str(h).Trim() + ":" + pad2(minutes)
    return { hm: hm, period: period }
end function

function formatLongDate(dt as object) as string
    weekdays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]
    months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
    dow = dt.GetDayOfWeek()
    month = dt.GetMonth()
    dayName = ""
    monthName = ""
    if dow >= 0 then
        if dow <= 6 then dayName = weekdays[dow]
    end if
    if month >= 1 then
        if month <= 12 then monthName = months[month - 1]
    end if
    return dayName + ", " + monthName + " " + Str(dt.GetDayOfMonth()).Trim()
end function

function formatUpdated(iso as dynamic) as string
    dt = parseIso(iso)
    if dt = invalid then return ""
    parts = formatClock(dt)
    return "Updated " + parts.hm + " " + parts.period
end function

function formatSent(iso as dynamic) as string
    dt = parseIso(iso)
    if dt = invalid then return ""
    parts = formatClock(dt)
    clock = parts.hm + " " + parts.period
    now = localNow()
    if sameCalendarDay(dt, now) then return "sent " + clock
    if sameCalendarDay(dt, yesterdayLocal(now)) then return "Yesterday " + clock
    months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
    name = ""
    month = dt.GetMonth()
    if month >= 1 and month <= 12 then name = months[month - 1]
    return name + " " + Str(dt.GetDayOfMonth()).Trim() + ", " + clock
end function

function sameCalendarDay(a as object, b as object) as boolean
    if a = invalid then return false
    if b = invalid then return false
    if a.GetYear() <> b.GetYear() then return false
    if a.GetMonth() <> b.GetMonth() then return false
    if a.GetDayOfMonth() <> b.GetDayOfMonth() then return false
    return true
end function

function yesterdayLocal(now as object) as object
    utc = CreateObject("roDateTime")
    base = utc.AsSeconds()
    i = 1
    while i <= 36
        ago = CreateObject("roDateTime")
        ago.FromSeconds(base - (3600 * i))
        ago.ToLocalTime()
        if not sameCalendarDay(ago, now) then return ago
        i = i + 1
    end while
    return now
end function

function wrapDetailText(text as string, width as integer) as object
    lines = []
    if text = "" then
        lines.Push("")
        return lines
    end if
    paragraphs = text.Split(Chr(10))
    for p = 0 to paragraphs.Count() - 1
        paragraph = asString(paragraphs[p])
        if paragraph = "" then
            lines.Push("")
        else
            words = paragraph.Split(" ")
            line = ""
            for w = 0 to words.Count() - 1
                word = asString(words[w])
                if word <> "" then
                    if line = "" then
                        line = word
                    else if Len(line) + 1 + Len(word) <= width then
                        line = line + " " + word
                    else
                        lines.Push(line)
                        line = word
                    end if
                end if
            end for
            if line <> "" then lines.Push(line)
        end if
    end for
    if lines.Count() = 0 then lines.Push("")
    return lines
end function

function localNow() as object
    dt = CreateObject("roDateTime")
    dt.ToLocalTime()
    return dt
end function

function refreshSecondsOf(board as object) as integer
    settings = aaGet(board, "settings")
    seconds = toInt(aaGet(settings, "refreshSeconds"))
    if seconds = 60 then return 60
    if seconds = 900 then return 900
    return 300
end function

function visibleCustom() as object
    result = []
    if m.board = invalid then return result
    hidden = {}
    settings = aaGet(m.board, "settings")
    hiddenList = asArray(aaGet(settings, "hiddenWidgets"))
    for i = 0 to hiddenList.Count() - 1
        key = asString(hiddenList[i])
        if key <> "" then hidden[key] = true
    end for
    widgets = asArray(aaGet(m.board, "customWidgets"))
    for i = 0 to widgets.Count() - 1
        widget = widgets[i]
        if type(widget) = "roAssociativeArray" then
            id = asString(aaGet(widget, "id"))
            skip = false
            if id <> "" then
                if hidden.DoesExist(id) then skip = true
            end if
            if not skip then result.Push(widget)
        end if
    end for
    return result
end function

function widgetLine(item as object) as string
    if type(item) <> "roAssociativeArray" then return ""
    parts = []
    label = asString(aaGet(item, "label"))
    value = asString(aaGet(item, "value"))
    detail = asString(aaGet(item, "detail"))
    if label <> "" then parts.Push(label)
    if value <> "" then parts.Push(value)
    if detail <> "" then parts.Push(detail)
    return joinBits(parts, dotSep())
end function

function slotsFor(available as integer, rowH as integer, total as integer, cap as integer) as integer
    if total <= 0 then return 0
    if rowH < 1 then return 0
    if cap < 1 then return 0
    fit = Int(available / rowH)
    if fit < 1 then fit = 1
    if fit > cap then fit = cap
    if total <= fit then return total
    room = available - 34
    fitWithMore = Int(room / rowH)
    if fitWithMore < 1 then fitWithMore = 1
    if fitWithMore > cap then fitWithMore = cap
    if total < fitWithMore then return total
    return fitWithMore
end function

function clampWindow(total as integer, focus as integer, slots as integer, start as integer) as object
    result = { focus: 0, start: 0, shown: 0 }
    if total < 1 then return result
    if slots < 1 then slots = 1
    if slots > total then slots = total
    if focus < 0 then focus = 0
    if focus >= total then focus = total - 1
    if start < 0 then start = 0
    if focus < start then start = focus
    if focus >= start + slots then start = focus - slots + 1
    if start + slots > total then start = total - slots
    if start < 0 then start = 0
    result.focus = focus
    result.start = start
    result.shown = slots
    return result
end function

function isAllDay(text as string) as boolean
    clean = LCase(trimText(text))
    clean = clean.Replace(" ", "")
    clean = clean.Replace("-", "")
    clean = clean.Replace("_", "")
    return clean = "allday"
end function

function formatEventClock(text as string) as string
    if isAllDay(text) then return "All Day"
    minutes = clockMinutes(text)
    if minutes < 0 then return trimText(text)
    hour = Int(minutes / 60)
    minute = minutes - (hour * 60)
    period = "AM"
    if hour >= 12 then period = "PM"
    hour12 = hour mod 12
    if hour12 = 0 then hour12 = 12
    return Str(hour12).Trim() + ":" + pad2(minute) + " " + period
end function

function formatEventLines(timeText as string, endText as string) as string
    if isAllDay(timeText) then return "All Day"
    startText = formatEventClock(timeText)
    if trimText(endText) = "" then return startText
    if isAllDay(endText) then return startText
    return startText + Chr(10) + formatEventClock(endText)
end function

function formatEventSpan(timeText as string, endText as string) as string
    if isAllDay(timeText) then return "All Day"
    startText = formatEventClock(timeText)
    if trimText(endText) = "" then return startText
    if isAllDay(endText) then return startText
    return startText + " – " + formatEventClock(endText)
end function

function clockMinutes(text as string) as integer
    clean = trimText(text)
    if Len(clean) < 3 then return -1
    colon = 0
    i = 1
    while i <= Len(clean)
        if Mid(clean, i, 1) = ":" then
            colon = i
            exit while
        end if
        i = i + 1
    end while
    if colon < 2 then return -1
    hour = toInt(Left(clean, colon - 1))
    minute = toInt(Mid(clean, colon + 1, 2))
    if hour < 0 or hour > 23 or minute < 0 or minute > 59 then return -1
    suffix = LCase(trimText(Mid(clean, colon + 3)))
    if suffix = "pm" and hour < 12 then hour = hour + 12
    if suffix = "am" and hour = 12 then hour = 0
    if suffix = "" then
        if hour < 8 then hour = hour + 12
    end if
    if hour > 23 then return -1
    return hour * 60 + minute
end function

function eventEndMinute(item as object, startMin as integer) as integer
    endMin = clockMinutes(asString(aaGet(item, "endTime")))
    if endMin < 0 or endMin <= startMin then return startMin + 45
    return endMin
end function

function countdownLabel(startMin as integer, endMin as integer, nowMin as integer) as string
    if nowMin >= startMin and nowMin < endMin then return "Now"
    if nowMin >= endMin then return ""
    delta = startMin - nowMin
    if delta < 60 then return "In " + Str(delta).Trim() + " min"
    hours = Int(delta / 60)
    mins = delta - (hours * 60)
    if mins = 0 then return "In " + Str(hours).Trim() + "h"
    return "In " + Str(hours).Trim() + "h " + Str(mins).Trim() + "m"
end function

function newestFirst(items as object, field as string) as object
    remaining = []
    for i = 0 to items.Count() - 1
        remaining.Push(items[i])
    end for
    ordered = []
    while remaining.Count() > 0
        best = 0
        bestStamp = parseIsoSeconds(aaGet(remaining[0], field))
        for i = 1 to remaining.Count() - 1
            stamp = parseIsoSeconds(aaGet(remaining[i], field))
            if stamp > bestStamp then
                best = i
                bestStamp = stamp
            end if
        end for
        ordered.Push(remaining[best])
        nextRemaining = []
        for i = 0 to remaining.Count() - 1
            if i <> best then nextRemaining.Push(remaining[i])
        end for
        remaining = nextRemaining
    end while
    return ordered
end function

function nextEventIndex(items as object) as integer
    nowMin = localNow().GetHours() * 60 + localNow().GetMinutes()
    count = items.Count()
    for i = 0 to count - 1
        item = items[i]
        startMin = clockMinutes(asString(aaGet(item, "time")))
        if startMin >= 0 then
            endMin = eventEndMinute(item, startMin)
            if nowMin < endMin then return i
        end if
    end for
    return -1
end function

function showOfficeCommute(day as object) as boolean
    if day = invalid then return false
    name = LCase(asString(aaGet(day, "name")))
    mode = LCase(asString(aaGet(day, "mode")))
    haven = false
    if Instr(1, name, "haven") > 0 and Instr(1, mode, "onsite") > 0 then haven = true
    office = false
    bmp = false
    if Instr(1, name, "bmp") > 0 or Instr(1, name, "bake more pies") > 0 then bmp = true
    if Instr(1, mode, "office") > 0 or Instr(1, mode, "onsite") > 0 then office = true
    if bmp and office then return true
    return haven
end function

function commuteLine(board as object) as string
    if board = invalid then return ""
    if not showOfficeCommute(aaGet(board, "dayType")) then return ""
    commute = aaGet(board, "commute")
    if type(commute) <> "roAssociativeArray" then return ""
    minutes = toInt(aaGet(commute, "minutes"))
    destination = asString(aaGet(commute, "destination"))
    if minutes <= 0 and destination = "" then return ""
    if destination = "" then return Str(minutes).Trim() + " min commute"
    if minutes <= 0 then return destination
    return Str(minutes).Trim() + " min to " + destination
end function

function hourlyLine(weather as object, unit as string) as string
    if type(weather) <> "roAssociativeArray" then return ""
    hourly = asArray(aaGet(weather, "hourly"))
    if hourly.Count() = 0 then return ""
    parts = []
    limit = hourly.Count()
    if limit > 6 then limit = 6
    for i = 0 to limit - 1
        slot = hourly[i]
        if type(slot) = "roAssociativeArray" then
            when = asString(aaGet(slot, "time"))
            temp = displayNumber(aaGet(slot, "tempC"), unit)
            if when <> "" and temp <> "" then parts.Push(when + " " + temp + degreeMark())
        end if
    end for
    return joinBits(parts, "   ")
end function

function rainLine(weather as object) as string
    if type(weather) <> "roAssociativeArray" then return ""
    note = asString(aaGet(weather, "rainNote"))
    if note <> "" then return note
    hourly = asArray(aaGet(weather, "hourly"))
    best = -1
    when = ""
    for i = 0 to hourly.Count() - 1
        slot = hourly[i]
        if type(slot) = "roAssociativeArray" then
            chance = toInt(aaGet(slot, "precipChance"))
            if chance > best then
                best = chance
                when = asString(aaGet(slot, "time"))
            end if
        end if
    end for
    if best < 30 then return ""
    if when = "" then return "Rain " + Str(best).Trim() + "%"
    return "Rain " + Str(best).Trim() + "% at " + when
end function

function ageMinutes(iso as dynamic) as integer
    utc = parseIsoSeconds(iso)
    if utc < 0 then return -1
    nowDt = CreateObject("roDateTime")
    delta = nowDt.AsSeconds() - utc
    if delta < 0 then delta = 0
    return Int(delta / 60)
end function

function agePhrase(minutes as integer) as string
    if minutes < 1 then return "just now"
    if minutes < 60 then return Str(minutes).Trim() + "m ago"
    hours = Int(minutes / 60)
    if hours < 48 then return Str(hours).Trim() + "h ago"
    return Str(Int(hours / 24)).Trim() + "d ago"
end function

function nightShouldDim(board as object) as boolean
    enabled = true
    startHour = 21
    endHour = 6
    if readRegistry("nightDim") = "0" then enabled = false
    if readRegistry("nightDim") = "1" then enabled = true
    if board <> invalid then
        settings = aaGet(board, "settings")
        if readRegistry("nightDim") = "" then
            if aaGet(settings, "nightDim") <> invalid then enabled = asBool(aaGet(settings, "nightDim"))
        end if
        hour = toInt(aaGet(settings, "nightDimHour"))
        if hour >= 0 and hour <= 23 and aaGet(settings, "nightDimHour") <> invalid then startHour = hour
        untilHour = toInt(aaGet(settings, "nightDimUntil"))
        if untilHour >= 0 and untilHour <= 23 and aaGet(settings, "nightDimUntil") <> invalid then endHour = untilHour
    end if
    if not enabled then return false
    current = localNow().GetHours()
    if startHour = endHour then return false
    if startHour < endHour then
        if current >= startHour and current < endHour then return true
        return false
    end if
    if current >= startHour or current < endHour then return true
    return false
end function

function backdropUri(id as string) as string
    if id = "dusk" then return "pkg:/images/bg_dusk.jpg"
    if id = "midnight" then return "pkg:/images/bg_midnight.jpg"
    if id = "mountains" then return "pkg:/images/bg_mountains.jpg"
    if id = "skyline" then return "pkg:/images/bg_skyline.jpg"
    if id = "slate" then return "pkg:/images/bg_slate.jpg"
    return "pkg:/images/tvos-backdrop.jpg"
end function

function nextBackdrop(id as string) as string
    order = ["predawn", "dusk", "midnight", "mountains", "skyline", "slate"]
    found = 0
    for i = 0 to order.Count() - 1
        if order[i] = id then found = i
    end for
    return order[(found + 1) mod order.Count()]
end function
