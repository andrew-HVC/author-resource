"""Build private Oracle 0.3 catalog r06 from a completed new store inventory.
Run locally with active.r05.json, material-catalog.r05.json, the 20261226
manifest, and the new inventory as positional arguments, in that order.
Never commit inventories, active configurations or catalogs to the public repo.
"""
import json, hashlib, sys, pathlib
P = pathlib.Path
def require(ok, message):
    if not ok:
        raise ValueError(message)
def blob(data):
    return hashlib.sha1(b'blob %d\0' % len(data) + data).hexdigest()
def encode(obj):
    return (json.dumps(obj, ensure_ascii=False, indent=2) + '\n').encode()
def build(active, catalog, manifest, inventory):
    a,c,m,v = [json.loads(p.read_bytes()) for p in (active,catalog,manifest,inventory)]
    require(blob(catalog.read_bytes()) == a['catalog']['git_blob_sha1'], 'Baseline catalog mismatch')
    require(a['release']==m['baseline_configuration']=='v03-corpus-20261223-r05', 'Unexpected baseline')
    require(c['vector_store_id']==a['corpus']['vector_store_id']==m['baseline_vector_store'], 'Store mismatch')
    store = v['vector_store_id']
    require(store.startswith('vs_') and store != c['vector_store_id'], 'Expected a separate new store')
    require(v['store_status']=='completed' and v['actual_count']==len(v['files'])==106,'Incomplete store')
    expected = {f['filename']:f for f in m['files']}
    files = {}
    for f in v['files']:
        name=f['filename']
        if name not in expected:
            name=name.encode('latin1').decode('utf8')
        files[name]=f
    require(len(files)==len(expected)==106 and files.keys()==expected.keys(), 'Filename mismatch')
    require(len({f['file_id'] for f in files.values()})==106,'Duplicate file ID')
    for name,f in files.items():
        require(f['status']=='completed' and f['file_id'].startswith('file-') and f['bytes']==expected[name]['bytes'], 'Check '+name)
    require(len(c['items'])==len({x['id'] for x in c['items']})==187, 'Material count')
    require({x['text_ref']['filename'] for x in c['items']}==files.keys(),'Catalog coverage')
    for x in c['items']:
        ref=x['text_ref']
        new=files[ref['filename']]['file_id']
        if x['id']=='МС-026':
            require(new!=ref['file_id'],'Old MS-026 still bound')
        ref['file_id']=new
    c['vector_store_id']=store
    c['source']=dict(baseline_release=a['release'],canonical_manifest=manifest.name,inventory=inventory.name)
    a['release']=a['corpus']['revision']='v03-corpus-20261226-r06'
    a['corpus']['vector_store_id']=store
    a['catalog']=dict(revision='0.3-r06',key='material-catalog.r06.json',git_blob_sha1=blob(encode(c)))
    a['source_commit']='d95b7fa5d8a3fca748fb81068afb0741f6a2fe07'
    for name,obj in [('material-catalog.r06.json',c),('active.r06.json',a)]:
        with P(name).open('xb') as out:
            out.write(encode(obj))
if __name__=='__main__':
    build(*map(P,sys.argv[1:]))
