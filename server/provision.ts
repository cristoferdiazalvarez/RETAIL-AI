import { z } from 'zod';
import { connect, createWorkspace, passwordHash } from './db';
const email=z.email().parse(process.env.ADMIN_EMAIL).toLowerCase();
const password=z.string().min(14).max(200).parse(process.env.ADMIN_PASSWORD);
const role=z.enum(['admin','director','manager','employee']).default('admin').parse(process.env.USER_ROLE);
const workspace=z.uuid().optional().parse(process.env.WORKSPACE_ID);
const db=await connect();
try{
  const result=await db.transaction(async tx=>{
    if(workspace){
      const [row]=await tx.query('SELECT id FROM workspaces WHERE id=$1 AND NOT demo',[workspace]);
      if(!row) throw new Error('Workspace missing');
    }
    const id=workspace??await createWorkspace(tx,false);
    await tx.query('INSERT INTO users VALUES($1,$2,$3,$4)',[email,passwordHash(password),role,id]);
    return id;
  });
  console.log(`Workspace: ${result}`);
}finally{await db.close();}
