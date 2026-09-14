/** Contrast for branded labels on white, the canvas and the tinted surface. */
export function readableAccent(hex:string){
 if(!/^#[0-9a-f]{6}$/i.test(hex))return false;
 const rgb=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255);
 const luminance=(values:number[])=>{const c=values.map(v=>v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4);return 0.2126*c[0]+0.7152*c[1]+0.0722*c[2];};
 const ink=luminance(rgb),surfaces=[1,luminance([247/255,246/255,241/255]),luminance(rgb.map(v=>v*0.1+0.9))];
 return surfaces.every(surface=>(surface+0.05)/(ink+0.05)>=4.5);
}
