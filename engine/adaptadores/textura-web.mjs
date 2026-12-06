// Dibujo SVG → textura RGBA en el navegador.
export async function texturaSvg(svg,ancho=1080){
  const url=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'})),i=new Image();i.src=url;await i.decode();
  const W=ancho,H=Math.round(ancho*i.naturalHeight/i.naturalWidth),c=Object.assign(document.createElement('canvas'),{width:W,height:H}),k=c.getContext('2d',{willReadFrequently:true});
  k.drawImage(i,0,0,W,H);URL.revokeObjectURL(url);return {W,H,d:k.getImageData(0,0,W,H).data};
}
