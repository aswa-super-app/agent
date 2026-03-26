const{PrismaClient}=require('@prisma/client');
const p=new PrismaClient();
p.user.create({data:{email:'admin@aswaadvisory.com',passwordHash:'$2b$12$5FedIaMpbYNwQTgH6A.3O.h5TAGNIMPmdg4d6Fn.IMa2tSXChbxgu',displayName:'ASWA Admin',role:'ADMIN',isActive:true}}).then(u=>{console.log('Created user:',u.id,u.email);return p.$disconnect()}).then(()=>process.exit(0)).catch(e=>{console.error('Error:',e.message||e);p.$disconnect().then(()=>process.exit(1))})
