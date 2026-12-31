// One decode per orientation. All 121 camera positions stay available during rapid direction changes.
import sharp from "sharp";
const folder = "public/bay04-v2";
for (const [profile, width, height] of [["wide", 360, 210], ["portrait", 216, 360]]) {
  const strips = [];
  for (let sheet = 0; sheet < 16; sheet++) {
    const filename = folder + "/sequence-" + profile + "-" + String(sheet).padStart(2, "0") + ".webp";
    const data = await sharp(filename).removeAlpha().resize(width * 4, height * 2, {fit:"fill"}).raw().toBuffer();
    for(let j=0; j<8 && strips.length<121; j++){
      const index = strips.length;
      const input = await sharp(data,{raw:{width:width*4,height:height*2,channels:3}})
        .extract({left:(j%4)*width,top:Math.floor(j/4)*height,width,height}).raw().toBuffer();
      strips.push({input,raw:{width,height,channels:3},left:(index%11)*width,top:Math.floor(index/11)*height});
    }
  }
  await sharp({create:{width:width*11,height:height*11,channels:3,background:"#000"}})
    .composite(strips).webp({quality:82}).toFile(folder+"/scroll-"+profile+".webp");
}
