const weekdays = [
  ['sunday','domingo','日'], ['monday','lunes','月'], ['tuesday','martes','火'],
  ['wednesday','miércoles','水'], ['thursday','jueves','木'], ['friday','viernes','金'], ['saturday','sábado','土']
];

export function recurringPrefix(text){
  const patterns=[
    [/^(?:每个?工作日|每個工作日|平日(?:毎日)?|毎営業日|毎平日|cada día laborable\b|every weekday\b)\s*/iu,{unit:'day'}],
    [/^(?:每天|每日|毎日|every day\b|daily\b|cada día\b|todos los días\b)\s*/iu,{unit:'calendar-day'}]
  ];
  for(const [pattern,rule] of patterns){const m=text.match(pattern);if(m)return {rule,tail:text.slice(m[0].length).trimStart()};}
  const week=text.match(/^每(?:周|星期)([日天一二三四五六])|^毎週([日月火水木金土])曜(?:日)?|^(?:every|cada)\s+(sunday|monday|tuesday|wednesday|thursday|friday|saturday|domingo|lunes|martes|miércoles|jueves|viernes|sábado)\b/iu);
  if(!week)return null;
  const on=week[1]?'日一二三四五六'.indexOf(week[1].replace('天','日')):week[2]?'日月火水木金土'.indexOf(week[2]):weekdays.findIndex(names=>names.includes(week[3].toLowerCase()));
  return {rule:{unit:'week',on,calendarDays:true},tail:text.slice(week[0].length).trimStart()};
}

function nextWeekday(base, target) {
  return (target - base.getDay() + 7) % 7 || 7;
}

// Parse a bounded prefix only. Its caller preserves the original title on invalid input.
export function internationalPrefix(source, base) {
  let tail = source, offset = 0, dateFound = false;
  const day = tail.match(/^(day after tomorrow|tomorrow|today|pasado mañana|mañana|hoy)(?![\p{L}\p{N}_])|^(明後日|明日|あした|今日)/iu);
  const weekday = tail.match(/^(?:next\s+|(?:el\s+)?pr[oó]ximo\s+)(sunday|monday|tuesday|wednesday|thursday|friday|saturday|domingo|lunes|martes|miércoles|jueves|viernes|sábado)(?![\p{L}\p{N}_])|^来週の?([日月火水木金土])曜(?:日)?/iu);
  if (day) {
    const token = day[0].toLowerCase();
    offset = ['day after tomorrow','pasado mañana','明後日'].includes(token) ? 2 : ['today','hoy','今日'].includes(token) ? 0 : 1;
    tail = tail.slice(day[0].length).trimStart();
    dateFound = true;
  } else if (weekday) {
    const target = weekdays.findIndex(names => names.includes((weekday[1] || weekday[2]).toLowerCase()));
    offset = weekday[2] ? 7 + (target + 6) % 7 - (base.getDay() + 6) % 7 : nextWeekday(base, target);
    tail = tail.slice(weekday[0].length).trimStart();
    dateFound = true;
  }
  const japanese = tail.match(/^(午前|午後)?(\d{1,2})時(?:(半)|(\d{1,2})分)?/u);
  const time = tail.match(/^(?:(at|a la[s]?)\s+)?(\d{1,2})(?::(\d{2}))?(?:\s*(am|pm|de la mañana|de la tarde|de la noche))?(?![\p{L}\p{N}_:])/iu);
  let hour, minute, period, size;
  if (japanese) {
    hour = +japanese[2]; minute = japanese[3] ? 30 : +(japanese[4] || 0);
    period = {午前:'am',午後:'pm'}[japanese[1]]; size = japanese[0].length;
  } else if (time && (time[1] || time[3] || time[4])) {
    hour = +time[2]; minute = +(time[3] || 0); size = time[0].length;
    const suffix = time[4]?.toLowerCase();
    period = suffix && (['am','de la mañana'].includes(suffix) ? 'am' : 'pm');
  }
  let dueTime = '';
  if (size) {
    if (hour > 23 || minute > 59 || (period && (hour < 1 || hour > 12))) return {invalid:true};
    if (period) hour = hour % 12 + (period === 'pm' ? 12 : 0);
    dueTime = String(hour).padStart(2,'0') + ':' + String(minute).padStart(2,'0');
    tail = tail.slice(size).replace(/^(?:までに|まで)/u,'').trimStart();
  }
  if (!dateFound && !dueTime) return null;
  return {offset, tail:tail.replace(/^[,，、：:\s]+/u,''), dueTime};
}
