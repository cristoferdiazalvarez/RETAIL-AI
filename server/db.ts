import { PGlite } from '@electric-sql/pglite';
import pg from 'pg';
import { mkdir, readFile } from 'node:fs/promises';
import { randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';
import type { Data } from './domain';
import { seed } from './domain';

export interface Database {
  query<T>(sql:string,params?:unknown[]):Promise<T[]>;
  transaction<T>(work:(db:Database)=>Promise<T>):Promise<T>;
  close():Promise<void>;
}

export async function connect(directory=process.env.PGDATA_LOCAL??'.data/postgres'):Promise<Database>{
  const url=process.env.DATABASE_URL;
  let db:Database;
  if(url){
    const pool=new pg.Pool({connectionString:url,max:5});
    const wrap=(conn:pg.Pool|pg.PoolClient):Database=>({
      query:async <T>(sql:string,params?:unknown[]) => (await conn.query(sql,params)).rows as T[],
      async transaction(work){
        const client=await pool.connect();
        try{
          await client.query('BEGIN');
          const result=await work(wrap(client));
          await client.query('COMMIT');
          return result;
        }catch(error){
          await client.query('ROLLBACK');
          throw error;
        }finally{client.release();}
      },
      close:()=>pool.end()
    });
    db=wrap(pool);
  }else{
    if(process.env.NODE_ENV==='production') throw new Error('DATABASE_URL is required in production');
    if(directory!=='memory://') await mkdir(directory,{recursive:true});
    const local=new PGlite(directory);
    const wrap=(conn:Pick<PGlite,'query'>):Database=>({
      query:async <T>(sql:string,params?:unknown[]) => (await conn.query<T>(sql,params)).rows,
      transaction:work=>local.transaction(tx=>work(wrap(tx))),
      close:()=>local.close()
    });
    db=wrap(local);
  }
  const schema=await readFile(new URL('../migrations/001.sql',import.meta.url),'utf8');
  await db.transaction(async tx=>{
    await tx.query('SELECT pg_advisory_xact_lock(767221)');
    for(const statement of schema.split(';').map(x=>x.trim()).filter(Boolean)) await tx.query(statement);
  });
  return db;
}

export function passwordHash(password:string,salt:string=randomUUID()){
  return `${salt}:${scryptSync(password,salt,64).toString('hex')}`;
}
const dummy=passwordHash(randomUUID());
export function passwordValid(password:string,encoded=dummy){
  const [salt]=encoded.split(':');
  return timingSafeEqual(Buffer.from(encoded),Buffer.from(passwordHash(password,salt)));
}
export async function createWorkspace(db:Database,demo:boolean,data:Data=seed()){
  const id=randomUUID();
  await db.query('INSERT INTO workspaces(id,demo,expires,data) VALUES($1,$2,$3,$4)',[id,demo,demo?new Date(Date.now()+86400000):null,JSON.stringify(data)]);
  return id;
}
