import pg from 'pg'
import {readFileSync} from 'node:fs'

const {Pool}=pg

/**
 * Converts SQLite-style `?` positional parameters to PostgreSQL `$1, $2, ...`.
 * Only replaces `?` outside single-quoted SQL string literals.
 */
export function toPgSql(sql){
 let index=0,inQuote=false,out=''
 for(let i=0;i<sql.length;i++){
  const ch=sql[i]
  if(ch==="'"){
   if(inQuote&&sql[i+1]==="'"){out+="''";i++;continue}
   inQuote=!inQuote;out+=ch;continue
  }
  if(ch==='?'&&!inQuote){out+='$'+(++index);continue}
  out+=ch
 }
 return out
}

export function wrapPgPool(pool){
 return {
  prepare(sql){
   const text=toPgSql(sql)
   return {
    bind(...values){
     return {
      async first(){
       const res=await pool.query(text,values)
       return res.rows[0]??null
      },
      async run(){
       const res=await pool.query(text,values)
       return {meta:{changes:res.rowCount??0}}
      },
      async all(){
       const res=await pool.query(text,values)
       return {results:res.rows}
      }
     }
    }
   }
  },
  async migrate(){
   const sql=readFileSync(new URL('../migrations/001_init.sql',import.meta.url),'utf8')
   await pool.query(sql)
  },
  close:()=>pool.end()
 }
}

export function createPgDB(connectionString=process.env.DATABASE_URL){
 if(!connectionString)throw new Error('DATABASE_URL is required for PostgreSQL.')
 const isLocal=/localhost|127\.0\.0\.1/.test(connectionString)||/sslmode=disable/i.test(connectionString)
 const pool=new Pool({
  connectionString,
  ssl:isLocal?false:{rejectUnauthorized:false}
 })
 return wrapPgPool(pool)
}
