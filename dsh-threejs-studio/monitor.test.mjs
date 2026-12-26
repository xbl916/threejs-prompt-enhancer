import {apply,handler} from './index.js'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'
const root=fs.mkdtempSync(path.join(os.tmpdir(),'monitor-'))
try{
 let route,closed=false
 const stop=applyMock()
 function applyMock(){
  let dispose
  apply({effect:f=>{dispose=f()},webServer:{register:o=>{route=o;return ()=>{closed=true}}}})
  return dispose
 }
 assert.equal(route.auth,'required');stop();assert(closed)
 const h=handler(root)
 function query(q,status=200,method='GET'){
  let data
  h({url:'/threejs-studio'+q,method},{writeHead:s=>assert.equal(s,status),end:b=>{data=b}})
  return data
 }
 assert.equal(JSON.parse(query('?op=count')).pending,0)
 const uuid=randomUUID(),dir=path.join(root,uuid)
 fs.mkdirSync(dir)
 fs.writeFileSync(dir+'/m-1-a.png','image')
 const write=status=>fs.writeFileSync(dir+'.json',JSON.stringify({uuid,status,modules:[{views:['m-1-a.png']}],events:[],final:{}}))
 write('制作中')
 assert.equal(JSON.parse(query('?op=count')).pending,1)
 assert.equal(JSON.parse(query('?op=jobs'))[0].uuid,uuid)
 const img='?op=image&id='+uuid+'&key='
 assert.equal(String(query(img+'m-1-a.png')),'image')
 query(img+'../index.js',404);query('',405,'POST')
 fs.unlinkSync(dir+'/m-1-a.png');fs.symlinkSync(dir+'.json',dir+'/m-1-a.png')
 query(img+'m-1-a.png',404)
 write('已完成');assert.equal(JSON.parse(query('?op=count')).pending,0)
 console.log('monitor OK')
}finally{fs.rmSync(root,{recursive:true,force:true})}
