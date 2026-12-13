"""Measure portable GLB payloads, not observed hardware VRAM. Usage: python FILE GLB_DIR OUTPUT_JSON."""
from pathlib import Path
import json, struct, sys

folder, out = map(Path,sys.argv[1:3])

def count_glb(path):
    b = path.read_bytes()
    magic, version, total, size, kind = struct.unpack_from('<4sIII4s',b)
    assert (magic,version,total,kind)==(b'glTF',2,len(b),b'JSON')
    meta = json.loads(b[20:20+size])
    binary = b[28+size:]
    acc = meta.get('accessors',[])
    meshes = meta.get('meshes',[])
    primitives = [p for m in meshes for p in m['primitives']]
    nodes = meta.get('nodes',[])
    assert primitives and not meta.get('extensionsRequired',[]),path
    assert all('uri' not in v for v in meta['buffers']),path
    # Triangle count includes repeated uses of the same mesh within the portable scene.
    triangles = 0
    for node in nodes:
        if 'mesh' not in node: continue
        for p in meshes[node['mesh']]['primitives']:
            count = acc[p.get('indices',p['attributes']['POSITION'])]['count']
            if p.get('mode',4)==4: triangles += count//3
            elif p.get('mode') in (5,6): triangles += max(0,count-2)
    attribute_ids={p['indices'] for p in primitives if 'indices' in p}
    attribute_ids.update(i for p in primitives for i in p['attributes'].values())
    components = {'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}
    component_bytes = {5120:1,5121:1,5122:2,5123:2,5125:4,5126:4}
    geom = sum(acc[i]['count']*components[acc[i]['type']]*component_bytes[acc[i]['componentType']]
               for i in attribute_ids)
    pixels = 0
    unknown_images = 0
    for image in meta.get('images',[]):
        assert 'bufferView' in image and 'uri' not in image,path
        view = meta['bufferViews'][image['bufferView']]
        start = view.get('byteOffset',0)
        if image['mimeType'] == 'image/png':
            width,height = struct.unpack_from('>II',binary,start+16)
            pixels += width*height
        else:
            unknown_images += 1
    return {
        'path':'GLB/'+path.name,
        'bytes':len(b),'meshes':len(meshes),'triangles':triangles,
        'materials':len(meta.get('materials',[])),
        'meshAttributeBytes':geom,'knownTextureRGBA8BytesNoMips':pixels*4,
        'unknownTextureDimensions':unknown_images,
        'nodes':[n.get('name') for n in nodes],
    }

results = {p.stem:count_glb(p) for p in sorted(folder.glob('*.glb'))}
assert results
out.write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n')
print(len(results),'portable assets measured;',sum(r['triangles'] for r in results.values()),'triangles across one of each; maximum',
      max(results,key=lambda k:results[k]['triangles']))
