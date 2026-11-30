"""Lee el calendario público de Diana (solo ocupado/libre) y guarda los días ocupados
en ocupados.json, que la web lee para pintar el calendario. Lo ejecuta GitHub cada hora."""
import datetime as dt, json, os, sys, urllib.request
from zoneinfo import ZoneInfo
import icalendar, recurring_ical_events

URL = os.environ.get('ICS_URL', 'https://calendar.google.com/calendar/ical/mypaula7%40gmail.com/public/basic.ics')
HORAS_MINIMAS = float(os.environ.get('HORAS_MINIMAS', '0'))  # 0 = cualquier evento ocupado cierra el día
SALIDA = os.environ.get('SALIDA', 'ocupados.json')
tz = ZoneInfo('Europe/Madrid')

datos = open(URL[7:], 'rb').read() if URL.startswith('file://') else urllib.request.urlopen(URL, timeout=30).read()
cal = icalendar.Calendar.from_ical(datos)
hoy = dt.datetime.now(tz).date()
fin = hoy + dt.timedelta(days=400)
dias = set()

def local(x):
    return x.astimezone(tz) if x.tzinfo else x.replace(tzinfo=tz)

for ev in recurring_ical_events.of(cal).between(hoy, fin):
    if str(ev.get('TRANSP', 'OPAQUE')).upper() == 'TRANSPARENT':
        continue  # evento marcado como "Disponible"
    ini = ev.get('DTSTART').dt
    fin_ev = ev.get('DTEND').dt if ev.get('DTEND') else None
    if isinstance(ini, dt.datetime):  # evento con horas
        ini = local(ini)
        fin_ev = local(fin_ev) if fin_ev else ini + dt.timedelta(hours=1)
        if (fin_ev - ini).total_seconds() / 3600 < HORAS_MINIMAS:
            continue
        d = ini.date()
        while True:
            dias.add(d)
            d += dt.timedelta(days=1)
            if dt.datetime.combine(d, dt.time(), tz) >= fin_ev:
                break
    else:  # evento de todo el día
        fin_ev = fin_ev or ini + dt.timedelta(days=1)
        d = ini
        while d < fin_ev:
            dias.add(d)
            d += dt.timedelta(days=1)

lista = sorted(x.isoformat() for x in dias if x >= hoy)
anio, semana, _ = hoy.isocalendar()
nuevo = {'comprobado': f'{anio}-S{semana:02d}', 'dias': lista}
with open(SALIDA, 'w') as f:
    json.dump(nuevo, f, ensure_ascii=False, indent=0)
print(f'{len(lista)} días ocupados')
