(() => {
  const prefix='https://qrbavxempotptnmflqoq.supabase.co/storage/v1/object/authenticated/cms-media-private/';
  const current=new WeakMap();
  let config;
  function show(image,src){
    const request={};current.set(image,request);
    if(typeof src!=='string'||!src.startsWith(prefix)){image.src=src||'';return;}
    async function load(){
      if(!config){
        const response=await fetch('/api/admin?action=config');
        if(!response.ok)throw Error('storage configuration');
        config=await response.json();
      }
      const token=await window.JAKAdminSession.token();
      const response=await fetch(src,{headers:{apikey:config.key,Authorization:'Bearer '+token},cache:'no-store'});
      if(!response.ok)throw Error('photo response');
      const blob=await response.blob();
      if(current.get(image)!==request)return;
      const preview=URL.createObjectURL(blob);
      const release=()=>{URL.revokeObjectURL(preview);image.removeEventListener('load',release);image.removeEventListener('error',release);};
      image.addEventListener('load',release);image.addEventListener('error',release);
      image.src=preview;
    }
    load().catch(()=>{if(current.get(image)===request)image.alt='사진을 불러오지 못했습니다.';});
  }
  window.JAKCmsMedia={show};
})();
