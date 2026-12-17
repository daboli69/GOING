#!/bin/bash
# Download IEM ASOS observations and GFS MOS forecasts for each stadium station. Usage: fetch.sh WX_DIR
here=$(cd "$(dirname "$0")" && pwd); mkdir -p "${1:-.}"; cd "${1:-.}"; cp "$here/stations.tsv" . 2>/dev/null; mkdir -p asos mos
cut -f2 stations.tsv | sort -u | while read a; do
  [ -s asos/$a.csv ] && continue
  for t in 1 2 3; do curl -s -m 300 -o asos/$a.csv "https://mesonet.agron.iastate.edu/cgi-bin/request/asos.py?station=$a&data=tmpf&data=sknt&data=p01i&data=wxcodes&year1=2010&month1=8&day1=1&year2=2026&month2=12&day2=17&tz=Etc/UTC&format=onlycomma&latlon=no&missing=M&trace=T&report_type=3" && [ $(wc -l < asos/$a.csv) -gt 1000 ] && break; sleep 5; done
  echo asos $a $(wc -l < asos/$a.csv); sleep 1
done
cut -f3 stations.tsv | sort -u | while read m; do for y in $(seq 2010 2026); do
  f=mos/$m-$y.csv; [ -s $f ] && continue
  for t in 1 2 3; do curl -s -m 200 -o $f "https://mesonet.agron.iastate.edu/cgi-bin/request/mos.py?station=$m&model=GFS&sts=$y-08-25T00:00Z&ets=$((y+1))-02-20T00:00Z&format=csv" && [ $(wc -l < $f) -gt 1 ] && break; sleep 5; done
  echo mos $m $y $(wc -l < $f); sleep 0.5
done; done
echo DONE
