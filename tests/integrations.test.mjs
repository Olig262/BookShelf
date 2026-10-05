import assert from 'node:assert/strict';
import test from 'node:test';
import { once } from 'node:events';
import { createApp } from '../server/app.ts';
import { openDatabase } from '../server/database.ts';
import { readLibrary, readSummary } from '../server/library-read.ts';
import { replyToMessage, packMessages } from '../server/telegram-replies.ts';

test('read API requires its token, validates filters, and never authorizes book writes', async t => {
  const db=openDatabase(':memory:'); const token='ab'.repeat(32);
  const server=createApp(db,{readToken:token}).listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(async()=>{await new Promise(resolve=>server.close(resolve));db.close();});
  const url=`http://127.0.0.1:${server.address().port}`;
  const request=(path,method='GET',auth=token)=>fetch(url+path,{method,headers:{Authorization:`Bearer ${auth}`}});
  assert.equal((await request('/api/read/books','GET','wrong')).status,401);
  assert.equal((await fetch(url+'/api/read/summary')).status,401);
  const summary=await (await request('/api/read/summary')).json();
  assert.deepEqual(summary,{total:8,planned:3,reading:2,finished:3,finishedPercent:37.5});
  const books=(await (await request('/api/read/books?query=%20%D0%9B%D0%95%D0%A1%20&status=finished')).json()).books;
  assert.deepEqual(books.map(book=>book.id),['demo-06']);
  assert.equal((await request('/api/read/books?status=bad')).status,400);
  assert.equal((await request('/api/read/books?query='+ 'a'.repeat(121))).status,400);
  for(const method of ['POST','PATCH','DELETE']) assert.equal((await request('/api/read/books',method)).status,405);
  assert.equal((await request('/api/books/demo-01/status','PATCH')).status,401);
  assert.equal(db.prepare('SELECT status FROM books WHERE id=?').get('demo-01').status,'planned');
});

test('bot refuses unauthorized users and groups before reading any library data',()=>{
  const reader={books(){throw Error('should not read');},summary(){throw Error('should not read');}};
  assert.deepEqual(replyToMessage({chat:{id:2,type:'private'},from:{id:2},text:'/summary'},1,reader),['Доступ закрыт']);
  assert.equal(replyToMessage({chat:{id:1,type:'group'},from:{id:1},text:'/summary'},1,reader),null);
  assert.equal(replyToMessage({chat:{id:1,type:'private'},text:'/summary'},1,reader),null);
});

test('bot commands and Russian phrases read fresh data, and empty search gives instructions',()=>{
  const db=openDatabase(':memory:');
  try{
    const reader={books:(query,status)=>readLibrary(db,query,status),summary:()=>readSummary(db)};
    const message=text=>({chat:{id:1,type:'private'},from:{id:1},text});
    assert.match(replyToMessage(message('  СТАТУС КНИГ  '),1,reader)[0],/Всего книг: 8/);
    assert.match(replyToMessage(message('Что я читаю?'),1,reader)[0],/Карта тихих мест/);
    assert.match(replyToMessage(message('/search ЛЕС'),1,reader).join('\n'),/Леснов/);
    assert.match(replyToMessage(message('/search'),1,reader)[0],/запрос/);
    db.prepare("UPDATE books SET status='finished' WHERE id='demo-04'").run();
    assert.doesNotMatch(replyToMessage(message('/reading'),1,reader).join('\n'),/Карта тихих мест/);
    db.exec('DELETE FROM books');
    assert.equal(readSummary(db).finishedPercent,0);
    assert.match(replyToMessage(message('/finished'),1,reader)[0],/нет книг/);
  }finally{db.close();}
});

test('bot distinguishes storage failures from empty results and splits long replies',()=>{
  const broken={books(){throw Error('private SQL details');},summary(){throw Error('private SQL details');}};
  const result=replyToMessage({chat:{id:1,type:'private'},from:{id:1},text:'/summary'},1,broken);
  assert.match(result[0],/временно недоступна/);assert.doesNotMatch(result[0],/SQL/);
  const records=Array.from({length:80},()=> '📚'.repeat(120));
  const chunks=packMessages(records);
  assert.ok(chunks.length>1);assert.ok(chunks.every(text=>text.length<=3500));
  assert.ok(chunks.every(text=>!/[\uD800-\uDBFF]$/.test(text)));
});
