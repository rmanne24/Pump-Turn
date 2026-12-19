const board=location.pathname==='/board'
const rawBase=(typeof process!=='undefined'&&process.env?.PUMPTURN_API_URL)||''
const apiBase=rawBase?rawBase.replace(/\/+$/,''):''
let group=board?new URLSearchParams(location.search).get('group')||'demo':localStorage.group||'demo'
async function parseJson(res){
 const text=await res.text()
 try{return JSON.parse(text)}catch{
  const msg=res.status===404
   ?'Backend API not reachable (HTTP 404). Check API_URL or proxy configuration.'
   :`Unexpected server response (HTTP ${res.status}).`
  const e=new Error(msg);e.status=res.status;throw e
 }
}
async function request(options={}){
 const res=await fetch(apiBase+(board?'/api/board':'/api/data')+'?group='+encodeURIComponent(group),{credentials:'include',...options})
 const data=await parseJson(res)
 if(!res.ok){const e=new Error(data.error||`Request failed (HTTP ${res.status})`);e.status=res.status;throw e}
 return data
}
export async function login(username,password){
 const res=await fetch(apiBase+'/api/auth/login',{method:'POST',credentials:'include',headers:{'Content-Type':'application/json'},body:JSON.stringify({username,password})})
 const data=await parseJson(res)
 if(!res.ok)throw new Error(data.error||'Sign in failed')
 return data
}
export async function register(username,password){
 const res=await fetch(apiBase+'/api/auth/register',{method:'POST',credentials:'include',headers:{'Content-Type':'application/json'},body:JSON.stringify({username,password})})
 const data=await parseJson(res)
 if(!res.ok)throw new Error(data.error||'Registration failed')
 return data
}
export async function logout(){
 await fetch(apiBase+'/api/auth/logout',{method:'POST',credentials:'include'})
 location.replace('/')
}
export const load=()=>request()
export function switchGroup(id){
 localStorage.group=id;localStorage.fid='F001';location.replace('/')
}
export async function post(current,action){
 const data=await request({method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({rev:current.rev,action})})
 if(action.type==='createGroup'){switchGroup(data.group);return data}
 return {...data,groups:current.groups.map(g=>g.id===group?{...g,village:data.pump.village,pump:data.pump.name}:g)}
}
export const boardOnly=board,prefs=localStorage
export function openBoard(){window.open('/board?group='+encodeURIComponent(group),'_blank','noopener')}
