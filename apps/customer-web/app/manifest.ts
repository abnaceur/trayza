import type { MetadataRoute } from 'next';
export default function manifest(): MetadataRoute.Manifest {
 return {name:'Courtyard Food Hall',short_name:'Courtyard',description:'Every kitchen. One table.',start_url:'/',scope:'/',display:'standalone',background_color:'#faf7f1',theme_color:'#193b32',icons:[{src:'/icons/hall-192.png',sizes:'192x192',type:'image/png'},{src:'/icons/hall-512.png',sizes:'512x512',type:'image/png',purpose:'maskable'}]};
}
