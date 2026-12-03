export function clinicLogoHtml(data, name){
  if(typeof data!=="string"||data.length>2800000||!/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(data))return "";
  const alt=String(name??"").replace(/[&<>"']/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[char]);
  return `<img src="${data}" alt="Logo de ${alt}" style="display:block;max-width:min(42mm,100%);width:auto;max-height:24mm;height:auto;object-fit:contain;margin:0 0 10px;">`;
}
