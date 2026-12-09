const fs = require('node:fs');
if (fs.existsSync('.env')) process.loadEnvFile('.env');
const password=process.env.ADMIN_PASSWORD;
if(!password || password.startsWith('CHANGE_ME') || password.length<12) throw new Error('Set ADMIN_PASSWORD to a new password of at least 12 characters in .env');
if(!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required');
const sql=require('postgres')(process.env.DATABASE_URL);
(async()=>{try {const hash=await require('bcryptjs').hash(password,12);const email=process.env.ADMIN_EMAIL || 'admin@example.com';const rows=await sql`update users set password_hash=${hash},updated_at=now() where email=${email} returning id`;if(rows.length!==1)throw new Error('Expected one existing administrator; check ADMIN_EMAIL');console.log('Administrator password reset.');}finally{await sql.end();}})().catch(e=>{console.error(e.message);process.exitCode=1;});
