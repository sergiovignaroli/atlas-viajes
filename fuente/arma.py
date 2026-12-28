"""Arma la app instalable (en web/, o en la raíz del repositorio) y el núcleo que usa el servidor."""
import hashlib,re,os
R=os.path.dirname(os.path.abspath(__file__))+'/'
W=R+'web/' if os.path.isdir(R+'web') else R+'../'
L=lambda f:open(R+f,encoding='utf8').read()
js="'use strict';{\n"+'\n'.join(L(f) for f in['app1.js','app1b.js','fotos.js','puertos.js','app2.js','app2b.js','app3.js','app4.js','app5.js'])+'\n}'
for k in'dcg':js=js.replace(f"'__{k.upper()}__'","'"+','.join(sorted(f[:-5]for f in os.listdir(W+'img/'+k)if f.endswith('.webp')))+"'")
h=re.sub(r'<meta name="claude:search"[^>]*>\n','',L('head.html'))
csp="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' blob: data: https://tile.openstreetmap.org; media-src blob:; connect-src 'self' blob: data: https://*.supabase.co https://open.er-api.com https://dolarapi.com https://nominatim.openstreetmap.org https://router.project-osrm.org; object-src 'none'; base-uri 'self'; form-action 'self'"
h=h.replace('<meta charset="utf-8">',f'<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="{csp}">\n<meta name="robots" content="noindex">\n<meta name="theme-color" content="#0d1d2b">\n<link rel="manifest" href="manifest.webmanifest"><link rel="icon" href="icon-192.png"><link rel="apple-touch-icon" href="icon-192.png">\n<link rel="stylesheet" href="vendor/leaflet.css">',1)
h=h.replace('initial-scale=1','initial-scale=1, viewport-fit=cover',1).replace('</style>',L('extra.css')+'</style>',1).replace('accept=".json,application/json"','accept=".json,.kml,.kmz,.zip"')
h+='\n<dialog id="dlg"></dialog>\n'+''.join(f'<script defer src="{s}"></script>\n' for s in['config.js','vendor/leaflet.js','vendor/jspdf.umd.min.js','vendor/jsQR.js','vendor/jszip.min.js','vendor/supabase.js','app.js'])+'</body></html>'
open(W+'app.js','w',encoding='utf8').write(js);open(W+'index.html','w',encoding='utf8').write(h)
v=hashlib.sha256((js+h+open(W+'config.js',encoding='utf8').read()+L('sw.js')).encode()).hexdigest()[:10]
open(W+'sw.js','w',encoding='utf8').write(L('sw.js').replace('__V__',v))
cola=L('nucleo-cola.js')
open(R+'servidor/nucleo.js','w',encoding='utf8').write('// Generado por arma.py: no editar a mano\n'+L('app1.js')+'\n'+L('app1b.js')+'\n'+cola)
