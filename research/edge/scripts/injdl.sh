#!/bin/bash
# NBA official injury reports, every 15 minutes, 11:00 AM to 11:45 PM ET, 2026-11-12 to 2026-12-10.
UA="Mozilla/5.0 (compatible; sports-research-script)"
cd raw/inj
d=2026-11-12
while [[ "$d" < "2026-12-11" ]]; do
  for h in 11 12 01 02 03 04 05 06 07 08 09 10 11P; do
    for m in 00 15 30 45; do
      if [ "$h" = 11 ]; then ap=AM; hh=11; elif [ "$h" = 12 ]; then ap=PM; hh=12; elif [ "$h" = 11P ]; then ap=PM; hh=11; else ap=PM; hh=$h; fi
      f="Injury-Report_${d}_${hh}_${m}${ap}.pdf"
      [ -s "$f" ] || [ -e "$f.404" ] && continue
      code=$(curl -s -o "$f" -w "%{http_code}" -A "$UA" "https://ak-static.cms.nba.com/referee/injury/$f")
      if [ "$code" != 200 ]; then rm -f "$f"; touch "$f.404"; fi
      sleep 0.25
    done
  done
  d=$(date -d "$d +1 day" +%F)
done
echo done
