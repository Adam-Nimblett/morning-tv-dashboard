function colorPrimary() as string
    return "#F8FAFCFF"
end function

function colorSecondary() as string
    return "#DCE6F5FF"
end function

function colorMuted() as string
    return "#DCE6F5B0"
end function

function colorFaint() as string
    return "#DCE6F566"
end function

function colorAmber() as string
    return "#F59E0BFF"
end function

function colorPanel() as string
    return "#0B101AD9"
end function

function colorLine() as string
    return "#FFFFFF26"
end function

function colorRule() as string
    return "#FFFFFF1A"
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
    m = month
    if m <= 2 then
        y = y - 1
        m = m + 12
    end if
    era = Int(y / 400)
    yoe = y - era * 400
    doy = Int((153 * (m - 3) + 2) / 5) + day - 1
    doe = yoe * 365 + Int(yoe / 4) - Int(yoe / 100) + doy
    days = era * 146097 + doe - 719468
    return days * 86400 + hour * 3600 + minute * 60 + second
end function

function parseIso(value as dynamic) as object
    text = asString(value)
    if Len(text) < 19 then return invalid
    if Mid(text, 5, 1) <> "-" then return invalid
    if Mid(text, 8, 1) <> "-" then return invalid
    marker = Mid(text, 11, 1)
    if marker <> "T" then
        if marker <> "t" then return invalid
    end if
    if Mid(text, 14, 1) <> ":" then return invalid
    if Mid(text, 17, 1) <> ":" then return invalid
    year = toInt(Mid(text, 1, 4))
    month = toInt(Mid(text, 6, 2))
    day = toInt(Mid(text, 9, 2))
    hour = toInt(Mid(text, 12, 2))
    minute = toInt(Mid(text, 15, 2))
    second = toInt(Mid(text, 18, 2))
    if month < 1 then return invalid
    if month > 12 then return invalid
    if day < 1 then return invalid
    if day > 31 then return invalid
    if hour < 0 then return invalid
    if hour > 23 then return invalid
    if minute < 0 then return invalid
    if minute > 59 then return invalid
    if second < 0 then return invalid
    if second > 60 then return invalid
    offsetMin = 0
    rest = ""
    if Len(text) > 19 then rest = Mid(text, 20)
    pos = 0
    sign = 1
    i = 1
    while i <= Len(rest)
        ch = Mid(rest, i, 1)
        if ch = "Z" or ch = "z" then
            pos = 0
            exit while
        else if ch = "+" or ch = "-" then
            if ch = "-" then sign = -1
            pos = i
            exit while
        end if
        i = i + 1
    end while
    if pos > 0 then
        hh = toInt(Mid(rest, pos + 1, 2))
        mm = 0
        if Len(rest) >= pos + 4 then
            if Mid(rest, pos + 3, 1) = ":" then
                mm = toInt(Mid(rest, pos + 4, 2))
            else
                mm = toInt(Mid(rest, pos + 3, 2))
            end if
        end if
        offsetMin = sign * (hh * 60 + mm)
    end if
    utc = epochSeconds(year, month, day, hour, minute, second) - (offsetMin * 60)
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
