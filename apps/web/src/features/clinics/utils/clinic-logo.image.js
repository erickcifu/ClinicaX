const invalid=()=>new Error("Selecciona un PNG o JPG válido de hasta 5 MB y 4096 × 4096 píxeles.");
export function sourceImageSize(bytes,type){
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  if(type==="image/png"&&bytes.length>=33&&[137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v))return{width:view.getUint32(16),height:view.getUint32(20)};
  if(type==="image/jpeg"&&bytes[0]===255&&bytes[1]===216){
    let p=2;
    while(p+4<=bytes.length){
      if(bytes[p++]!==255)throw invalid();while(p<bytes.length&&bytes[p]===255)p++;if(p+3>bytes.length)throw invalid();
      const marker=bytes[p++];if(marker===217||marker===218)break;
      const length=view.getUint16(p);if(length<2||p+length>bytes.length)throw invalid();
      if([192,193,194,195,197,198,199,201,202,203,205,206,207].includes(marker)){if(length<8)throw invalid();return{height:view.getUint16(p+3),width:view.getUint16(p+5)};}
      p+=length;
    }
  }
  throw invalid();
}
export async function prepareClinicLogo(file){
  if(!file||!["image/png","image/jpeg"].includes(file.type)||file.size>5*1024*1024)throw invalid();
  const {width,height}=sourceImageSize(new Uint8Array(await file.arrayBuffer()),file.type);
  if(!width||!height||width>4096||height>4096)throw invalid();
  const url=URL.createObjectURL(file),image=new Image();
  try{
    await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=()=>reject(invalid());image.src=url;});
    if(!image.naturalWidth||!image.naturalHeight||image.naturalWidth>4096||image.naturalHeight>4096)throw invalid();
    const scale=Math.min(1,512/image.naturalWidth,512/image.naturalHeight),canvas=document.createElement("canvas");
    canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
    const context=canvas.getContext("2d");if(!context)throw new Error("No fue posible preparar el logo en este navegador");
    context.drawImage(image,0,0,canvas.width,canvas.height);
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/png"));if(!blob||blob.size>2*1024*1024)throw invalid();
    return{file:new File([blob],"clinic-logo.png",{type:"image/png"}),preview:canvas.toDataURL("image/png")};
  }finally{URL.revokeObjectURL(url);image.onload=null;image.onerror=null;}
}
