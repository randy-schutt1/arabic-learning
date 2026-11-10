import json,sys,unicodedata,re
HARAKAT=set('ًٌٍَُِّْٰ')
LETTERS=set(chr(c) for c in range(0x0621,0x064B))
def check(word):
    probs=[]
    if unicodedata.normalize('NFC',word)!=word: probs.append('not NFC')
    if 'ـ' in word: probs.append('tatweel')
    chars=list(word)
    for i,ch in enumerate(chars):
        if ch not in LETTERS: continue
        nxt=chars[i+1] if i+1<len(chars) else ''
        if nxt in HARAKAT: continue
        prev_mark=chars[i-1] if i>0 else ''
        # allowed bare: long vowels, alif of al-, alif maqsura, final pausal letter
        if ch in 'اى': continue
        if ch=='و' and prev_mark=='ُ': continue
        if ch=='ي' and prev_mark=='ِ': continue
        if ch=='ل' and i>=1 and chars[i-1]=='ا' and i==1: continue
        if ch=='ل' and i>=2 and chars[i-1]=='ا' and chars[i-2] in 'وبفكل': continue
        if i==len(chars)-1: probs.append(f'final bare {ch}'); continue
        probs.append(f'bare {ch} at {i}')
    return probs
def walk(o,path=''):
    if isinstance(o,dict):
        for k,v in o.items():
            if k in('ar','tiles') or (k=='pausalForm'):
                vals=v if isinstance(v,list) else [v]
                for t in vals:
                    if isinstance(t,str) and t.strip():
                        for w in re.findall(r'[ء-ٰ]+',t):
                            p=check(w)
                            if p: print(f'{path}.{k}: {w} -> {p}')
            walk(v,path+'.'+k)
    elif isinstance(o,list):
        for i,v in enumerate(o): walk(v,f'{path}[{i}]')
for f in sys.argv[1:]:
    print('==',f); walk(json.load(open(f)))
