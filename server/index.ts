import { createApp } from './app';
import { connect } from './db';
const db=await connect();
const server=createApp(db).listen(Number(process.env.PORT??3001),'0.0.0.0',()=>console.log('RETAIL AI API ready'));
for(const signal of ['SIGINT','SIGTERM']) process.on(signal,()=>server.close(()=>void db.close()));
