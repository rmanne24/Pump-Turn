import express from 'express'
import {pathToFileURL} from 'node:url'
import {api} from './api.js'
import {createPgDB} from './pg-db.js'

function parseOrigins(raw){
 if(!raw)return []
 return String(raw).split(',').map(s=>s.trim()).filter(Boolean).map(s=>{
  if(/^https?:\/\//.test(s))return s.replace(/\/+$/,'')
  const host=s.includes('.')||s.startsWith('localhost')?s:`${s}.onrender.com`
  return `https://${host}`
 })
}

export function createApp(db,env=process.env){
 const app=express()
 app.set('trust proxy',1)
 const allowed=parseOrigins(env.CORS_ORIGIN)

 app.use((req,res,next)=>{
  const origin=req.headers.origin
  if(origin&&allowed.includes(origin)){
   res.setHeader('Access-Control-Allow-Origin',origin)
   res.setHeader('Access-Control-Allow-Credentials','true')
   res.setHeader('Access-Control-Allow-Headers','Content-Type')
   res.setHeader('Access-Control-Allow-Methods','GET, POST, OPTIONS')
   res.setHeader('Vary','Origin')
  }
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('Referrer-Policy','same-origin')
  if(req.method==='OPTIONS')return res.status(204).end()
  next()
 })

 app.use(express.raw({type:'*/*',limit:'64kb'}))

 app.all(/^\/api(\/|$)/,async(req,res)=>{
  try{
   const proto=req.protocol||'http'
   const host=req.get('host')||'localhost'
   const url=`${proto}://${host}${req.originalUrl}`
   const headers=new Headers()
   for(const [k,v] of Object.entries(req.headers)){
    if(v===undefined)continue
    if(Array.isArray(v))for(const item of v)headers.append(k,item)
    else headers.set(k,v)
   }
   const hasBody=req.method!=='GET'&&req.method!=='HEAD'&&Buffer.isBuffer(req.body)&&req.body.length>0
   const webReq=new Request(url,{method:req.method,headers,body:hasBody?req.body:undefined})
   const webRes=await api(webReq,db,env)
   res.status(webRes.status)
   const cookies=webRes.headers.getSetCookie?.()||[]
   for(const [k,v] of webRes.headers.entries()){
    if(k.toLowerCase()==='set-cookie')continue
    res.setHeader(k,v)
   }
   if(cookies.length)res.setHeader('Set-Cookie',cookies)
   console.log(`${req.method} ${req.path} -> ${webRes.status}`)
   const buf=Buffer.from(await webRes.arrayBuffer())
   res.send(buf)
  }catch(e){
   console.error(e)
   res.status(500).json({error:'Internal server error'})
  }
 })

 return app
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const db=createPgDB(process.env.DATABASE_URL)
 await db.migrate()
 const port=Number(process.env.PORT||4173)
 const app=createApp(db,process.env)
 app.listen(port,'0.0.0.0',()=>{
  console.log(`PumpTurn API listening on port ${port} (CORS origins: ${process.env.CORS_ORIGIN||'none'})`)
 })
}
