# Junta a pagina em poucos arquivos (pasta "site") para o artefato "Teste da visita 3D". Rode depois de "npm run build".
import re,shutil,pathlib as P
d=P.Path('dist');o=P.Path('site');[f.unlink() for f in o.rglob('*') if f.is_file()];(o/'exemplo').mkdir(parents=True,exist_ok=True)
h=(d/'index.html').read_text()
js=re.search(r'<script[^>]*src="\./(assets/[^"]+)"[^>]*></script>',h);css=re.search(r'<link[^>]*href="\./(assets/[^"]+\.css)"[^>]*>',h)
code=(d/js[1]).read_text().replace('</script','<\\/script').replace('<!--','<\\!--')
conv=next((d/'assets').glob('convert.worker-*'));caps=next((d/'assets').glob('section-caps*'))
print(set(re.findall(r'.{50}convert\.worker-[^"]+".{40}',code)))
h=h.replace(js[0],'').replace(css[0],'<style>'+(d/css[1]).read_text()+'</style>').replace('</body>','<script type="module">'+code+'</script></body>')
(o/'index.html').write_text(h);(o/'assets').mkdir(exist_ok=True)
shutil.copy(conv,o/'assets'/conv.name)
for f in ['fragments-worker.js','web-ifc.wasm']: shutil.copy(d/f,o/f)
for f in (d/'exemplo').iterdir(): shutil.copy(f,o/'exemplo'/f.name)

(o/'pessoas').mkdir(exist_ok=True)
(o/'draco').mkdir(exist_ok=True)
for f in (d/'draco').iterdir(): shutil.copy(f,o/'draco'/f.name)
for f in P.Path('src/lib/visit/people').glob('*.bin'): shutil.copy(f,o/'pessoas'/('tv.mp4' if f.name=='tv.bin' else f.name))
