// Uses the existing translated result display as the presentation boundary.
const ID=id=>document.getElementById(id);
const labels={
 ja:['画像の保存と投稿','結果画像を保存','Xの投稿画面を開く','結果画像を準備中です。','画像を保存して投稿画面で添付してください。','画像を作れませんでした。本文とURLは共有できます。'],
 en:['Save image and post','Save result image','Open X composer','Preparing the result image.','Save the image and attach it to your post.','Could not create the image. Text and link can still be shared.'],
 de:['Bild speichern und posten','Ergebnisbild speichern','X-Beitrag öffnen','Ergebnisbild wird erstellt.','Bild speichern und anhängen.','Bild nicht verfügbar. Text und Link bleiben teilbar.'],
 es:['Guardar y publicar','Guardar imagen','Abrir publicación en X','Preparando la imagen.','Guarda la imagen y adjúntala al publicar.','No se pudo crear la imagen. Puedes compartir el texto y el enlace.'],
 fr:['Enregistrer et publier','Enregistrer l’image','Ouvrir la publication sur X','Préparation de l’image.','Enregistrez l’image puis joignez-la à la publication.','Image indisponible. Le texte et le lien restent partageables.'],
 id:['Simpan dan kirim','Simpan gambar','Buka kiriman X','Menyiapkan gambar.','Simpan gambar lalu lampirkan ke kiriman.','Gambar gagal dibuat. Teks dan tautan masih dapat dibagikan.'],
 it:['Salva e pubblica','Salva immagine','Apri la pubblicazione su X','Preparazione dell’immagine.','Salva l’immagine e allegala al post.','Immagine non disponibile. Puoi condividere testo e link.'],
 ko:['이미지 저장 및 게시','결과 이미지 저장','X 게시 화면 열기','결과 이미지 준비 중입니다.','이미지를 저장한 뒤 게시물에 첨부하세요.','이미지를 만들지 못했습니다. 텍스트와 링크는 공유할 수 있습니다.'],
 'pt-BR':['Salvar e publicar','Salvar imagem','Abrir publicação no X','Preparando a imagem.','Salve a imagem e anexe-a à publicação.','Não foi possível criar a imagem. Compartilhe o texto e o link.'],
 ru:['Сохранить и опубликовать','Сохранить изображение','Открыть редактор X','Изображение готовится.','Сохраните изображение и прикрепите к записи.','Изображение недоступно. Текст и ссылку можно отправить.'],
 th:['บันทึกและโพสต์','บันทึกภาพผลลัพธ์','เปิดหน้าโพสต์ X','กำลังเตรียมภาพ','บันทึกภาพแล้วแนบในโพสต์','ไม่สามารถสร้างภาพได้ แต่ยังแชร์ข้อความและลิงก์ได้'],
 tr:['Kaydet ve gönder','Sonuç görselini kaydet','X gönderi ekranını aç','Sonuç görseli hazırlanıyor.','Görseli kaydedip gönderiye ekle.','Görsel hazırlanamadı. Metin ve bağlantı paylaşılabilir.'],
 vi:['Lưu và đăng','Lưu ảnh kết quả','Mở trình soạn X','Đang chuẩn bị ảnh.','Lưu ảnh rồi đính kèm vào bài đăng.','Không tạo được ảnh. Vẫn có thể chia sẻ văn bản và liên kết.'],
 'zh-Hans':['保存图片并发帖','保存结果图片','打开 X 发帖页面','正在准备结果图片。','请保存图片，然后在帖子中添加附件。','无法生成图片，仍可分享文字和链接。'],
 'zh-Hant':['儲存圖片並發文','儲存結果圖片','開啟 X 發文頁面','正在準備結果圖片。','請儲存圖片，再將它附加到貼文。','無法產生圖片，仍可分享文字和連結。']
};
let token=0,file=null,blobUrl=null,data=null,busy=false,failed=false;
export function clearGorillaResultImage(){
 token++;if(blobUrl)URL.revokeObjectURL(blobUrl);
 file=null;blobUrl=null;data=null;busy=false;failed=false;
 const box=ID('result-image-actions');box.hidden=true;box.open=false;
 ID('result-image-save').hidden=true;ID('result-image-save').removeAttribute('href');
 ID('result-image-intent').removeAttribute('href');ID('result-image-status').textContent='';
}
function snapshot(title,portrait,cleared){
 const read=n=>n?.textContent.trim()??'', by=id=>read(ID(id));
 return {title,outcome:by('result-title'),description:by('result-message'),portrait,cleared,
 scoreLabel:read(document.querySelector('#result-screen .final-score span')),score:by('result-score'),
 record:ID('result-new-record').hidden?'':read(ID('result-new-record')),
 bestLabel:by('result-best-score-label'),best:by('result-best-score-value'),
 metrics:[...document.querySelectorAll('#result-screen .result-stats > div')].map(n=>[read(n.querySelector('dt')),read(n.querySelector('dd'))])};
}
function paint(d,language){
 const c=document.createElement('canvas'),ctx=c.getContext('2d');if(!ctx)throw Error('Canvas unavailable');
 const W=920,rows=[],panels=[];let y=77;
 const font=(s,w)=>w+' '+s+'px system-ui,-apple-system,"Noto Sans CJK JP",sans-serif';
 const segmenter=typeof Intl.Segmenter==='function'?new Intl.Segmenter(language,{granularity:'grapheme'}):null;
 function add(v,size,weight,ink,x=460,width=710){
  if(!v)return;ctx.font=font(size,weight);let line='';
  const push=()=>{if(line.trim()){const text=line.trim();rows.push({text,x:x-ctx.measureText(text).width/2,y,size,weight,ink});y+=Math.ceil(size*1.42);}};
  for(const g of segmenter?[...segmenter.segment(v)].map(k=>k.segment):Array.from(v)){
   if(line&&ctx.measureText(line+g).width>width){push();line=g.trimStart();}else line+=g;
  }push();
 }
 add(d.title,42,900,'#f1fff8');y+=8;
 let portraitY=null;
 if(d.portrait){
  portraitY=y;
  panels.push([322,portraitY-7,276,276,26,'#0d2929',d.cleared?'#7cad89':'#739593']);
  y+=290;
 }
 const outcomeY=y-8;add(d.outcome,48,900,'#f4fff5');panels.push([86,outcomeY,748,y-outcomeY+5,14,d.cleared?'#263c2d':'#142e2d','#eef8ee']);y+=20;
 add(d.description,29,630,'#bdcfca');y+=18;
 const scoreY=y-10;add(d.scoreLabel,27,800,'#d4f48a');add(d.score,83,900,'#f4fff5');panels.push([86,scoreY,748,y-scoreY+12,24,'#263c2d','#587248']);y+=32;
 if(d.record){const before=y-6;add(d.record,32,800,'#ffdd74');panels.push([86,before,748,y-before+5,17,'#2b3526','#6b6035']);y+=22;}
 const bestY=y-4;add(d.bestLabel,25,650,'#c2dad2');add(d.best,36,840,'#ffd95d');panels.push([86,bestY,748,y-bestY+8,24,'#112b2b','#4e5b37']);y+=28;
 const start=y,tile=240,gap=14;
 let last=start;
 for(const [i,[k,v]] of d.metrics.entries()){
  y=start+18;const x=86+i*(tile+gap)+tile/2;
  add(k,26,700,'#bbd7cf',x,tile-28);add(v,37,850,'#f4fff5',x,tile-28);last=Math.max(last,y+16);
 }
 for(const [i] of d.metrics.entries())panels.push([86+i*(tile+gap),start,tile,last-start,22,'#0b2524',null]);
 c.width=W;c.height=last+70;
 const sky=ctx.createLinearGradient(0,0,W,c.height);sky.addColorStop(0,'#153635');sky.addColorStop(1,'#071d20');
 ctx.fillStyle=sky;ctx.fillRect(0,0,W,c.height);
 const panel=(x,y,w,h,r,color,stroke)=>{ctx.fillStyle=color;ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=2;ctx.stroke();}};
 panel(37,38,846,c.height-76,32,'#112c2d','#365a55');panels.forEach(p=>panel(...p));
 if(portraitY!==null){
  ctx.save();ctx.beginPath();ctx.roundRect(329,portraitY,262,262,21);ctx.clip();
  ctx.drawImage(d.portrait,329,portraitY,262,262);
  ctx.restore();
 }
 for(const r of rows){ctx.font=font(r.size,r.weight);ctx.fillStyle=r.ink;ctx.textBaseline='top';ctx.fillText(r.text,r.x,r.y);}
 return c;
}
export function prepareGorillaResultImage({title,text,url,tags,language,portrait,cleared}){
 clearGorillaResultImage();
 const id=token,w=labels[language]??labels.en;
 const box=ID('result-image-actions'),save=ID('result-image-save'),intent=ID('result-image-intent'),status=ID('result-image-status');
 box.querySelector('summary').textContent=w[0];save.textContent=w[1];intent.textContent=w[2];status.textContent=w[3];
 const destination=new URL('https://x.com/intent/tweet');
 destination.searchParams.set('text',[text,url,tags].join('\n'));intent.href=destination.href;
 data={text:[text,tags].join('\n'),url,intent:destination.href};box.hidden=false;
 const fields=snapshot(title,portrait,cleared);
 const fail=()=>{if(id===token){failed=true;status.textContent=w[5];}};
 const build=()=>{if(id!==token)return;try{paint(fields,language).toBlob(blob=>{
  if(id!==token)return;if(!blob){fail();return;}
  try{file=typeof File==='function'?new File([blob],'gorilla-downpour-result.png',{type:'image/png'}):null;
   blobUrl=URL.createObjectURL(blob);save.href=blobUrl;save.hidden=false;status.textContent=w[4];
  }catch{fail();}
 },'image/png');}catch{fail();}};
 if(document.fonts?.status==='loading')document.fonts.ready.then(build,build);else build();
}
export function shareGorillaResultImage(){
 if(!data||busy)return;
 const box=ID('result-image-actions');
 const open=()=>window.open(data.intent,'_blank','noopener,noreferrer');
 if(!blobUrl){box.open=true;if(failed)open();return;}
 let native=false;
 try{native=!!file&&typeof navigator.share==='function'&&navigator.canShare?.({files:[file]})===true&&navigator.canShare({files:[file],text:data.text,url:data.url})===true;}catch{}
 if(!native){box.open=true;ID('result-image-save').click();open();return;}
 busy=true;const id=token;
 const settle=error=>{if(id!==token)return;busy=false;if(error&&error.name!=='AbortError')box.open=true;};
 try{Promise.resolve(navigator.share({files:[file],text:data.text,url:data.url})).then(()=>settle(),settle);}catch(error){settle(error);}
}
