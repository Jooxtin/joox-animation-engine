// Piezas dibujadas de los personajes por configuración. Todas comparten lienzo y anclas, así que cualquier cara va con
// cualquier pelo, ropa y accesorio. No usa fotos ni archivos: cada pieza es texto SVG en el lenguaje gráfico del elenco.
export const TINTA='#211a1d',lienzo=(s,alto=1920)=>`<svg xmlns="http://www.w3.org/2000/svg" width="540" height="${alto/2}" viewBox="0 0 1080 ${alto}">${s}</svg>`,CABEZA=820;
export const p=(d,a)=>`<path d="${d}" ${a} />`,relleno=c=>`fill="${c}" stroke="none"`,linea=(c,w)=>`fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"`,n=v=>+v.toFixed(2);
export const mezcla=(a,b,k)=>'#'+[1,3,5].map(i=>Math.round(parseInt(a.slice(i,i+2),16)*(1-k)+parseInt(b.slice(i,i+2),16)*k).toString(16).padStart(2,'0')).join('');

/** Contorno del rostro y sombra de la mandíbula. */
export const ROSTROS={
  redondo:{c:'M-115 92C-101 50-58 35-6 35C48 34 97 52 112 94C127 128 123 168 110 197C91 238 47 264 3 265C-43 265-90 240-108 200C-125 166-129 128-115 92Z',s:'M-110 176C-92 224-44 250 4 251C50 250 88 230 108 190C96 240 46 264 3 265C-43 265-90 240-108 200Z'},
  alargado:{c:'M-99 84C-86 44-46 28 2 28C48 28 86 46 98 86C108 120 105 160 95 194C84 232 50 270 22 283Q2 290-18 283C-48 270-83 230-93 192C-104 156-108 118-99 84Z',s:'M-96 178C-84 222-50 258-18 270Q2 276 22 270C50 256 82 222 97 180C88 232 50 270 22 283Q2 290-18 283C-48 270-83 230-93 192Z'},
  ovalado:{c:'M-106 90C-94 48-52 32-2 32C50 32 94 50 105 92C117 128 113 166 99 196C82 236 42 268 2 270C-40 268-82 236-98 196C-114 162-119 126-106 90Z',s:'M-101 180C-84 226-42 256 2 257C44 256 82 226 100 182C88 232 42 268 2 270C-40 268-82 236-98 196Z'},
  cuadrado:{c:'M-112 88C-100 48-56 34-4 34C50 34 98 50 110 90C121 126 120 160 114 190C108 222 84 250 48 264Q0 274-46 264C-82 250-106 222-112 190C-120 158-124 124-112 88Z',s:'M-113 172C-106 214-84 240-46 252Q0 262 48 252C84 240 108 214 115 172C116 206 84 250 48 264Q0 274-46 264C-82 250-106 222-112 190Z'},
  mejillas:{c:'M-116 100C-104 56-60 40-4 40C54 40 104 58 116 102C130 138 130 176 114 206C92 244 48 262 2 262C-46 262-92 244-112 206C-130 174-130 138-116 100Z',s:'M-114 190C-96 232-48 250 2 250C50 250 96 232 116 192C100 238 48 262 2 262C-46 262-92 244-112 206Z'},
  maduro:{c:'M-106 88C-94 48-52 32-2 32C50 32 94 48 105 90C114 124 114 158 108 186C106 210 94 234 70 252C44 272-40 272-66 252C-90 234-104 210-106 186C-114 156-118 122-106 88Z',s:'M-107 180C-102 212-88 232-64 244C-40 262 44 262 70 244C94 230 106 208 109 178C108 208 94 234 70 252C44 272-40 272-66 252C-90 234-104 210-106 186Z'}};
/** Pelo: masa, mechones de luz y cuánto baja por la nuca. */
export const PELOS={
  // Corto por los lados y con mechones hacia arriba.
  mechones:{nuca:.60,d:'M-114 130Q-134 104-127 72Q-128 46-112 26Q-120 4-104-14Q-97 2-84 6Q-84-20-60-38Q-58-16-43-8Q-36-36-8-52Q-12-26 6-14Q22-40 52-46Q42-24 52-8Q72-26 98-20Q84-2 92 14Q112 12 124 26Q112 34 120 52Q134 76 126 104L108 132Q108 104 94 86Q80 66 58 60Q38 72 14 62Q-8 74-32 64Q-58 76-82 72Q-98 92-104 130Z',
    luz:['M-96 40Q-86 18-72 4M-60 40Q-50 10-30-12M-18 38Q-8 8 14-12M28 38Q40 12 60-6M72 44Q84 26 100 22',5]},
  // Liso, con raya al centro y una cortina a cada lado.
  cortinas:{nuca:.74,d:'M0 14C-30 24-62 58-70 136Q-84 120-82 98Q-90 130-88 168Q-104 148-102 120Q-112 152-106 188Q-140 146-136 84C-134 30-92-8-46-20Q-18-28 2-14Q22-30 52-20C98-8 138 32 139 86Q142 148 109 188Q115 152 104 120Q107 148 91 168Q93 130 84 98Q86 120 72 136C64 58 32 24 0 14Z',
    luz:['M-8 4C-48 18-82 60-88 118M-22-6C-78 10-108 54-116 110M10 4C50 18 84 60 90 118M26-6C82 10 112 54 119 110M1-12V10',3.6]},
  rizado:{nuca:.62,d:'M-112 130Q-130 108-123 84Q-141 68-129 45Q-139 20-112 11Q-111-15-84-15Q-73-41-46-33Q-27-57-2-41Q23-59 45-37Q73-45 85-19Q113-18 115 9Q139 19 129 45Q143 69 125 87Q129 110 112 132Q109 106 97 90Q92 72 74 74Q62 58 42 68Q24 54 4 66Q-16 54-34 68Q-54 58-66 76Q-86 74-93 92Q-107 106-112 130Z',
    luz:['M-96 34q12-17 28-8M-52 8q14-14 28-4M8 0q15-13 29 2M62 22q16-11 28 5M-18 34q12-10 24 0M34 40q12-9 22 1',4.4]},
  rapado:{nuca:.52,d:'M-114 124Q-127 94-118 64Q-104 12-56-5Q-4-19 52-5Q104 12 118 64Q128 94 112 126Q111 104 101 86Q90 60 60 53Q4 42-56 53Q-88 60-100 86Q-111 104-114 124Z',luz:['M-72 20Q-8-4 58 16',3.6]},
  melena:{nuca:.80,detras:{d:'M-126 70C-150 150-154 250-132 336Q-100 358-72 342Q-30 352 4 344Q44 354 78 342Q108 356 136 334C156 250 152 150 130 70Q60-6 2-6Q-60-6-126 70Z',z:-70,hondo:.30,sigue:.8,propia:true},
    d:'M-16 6C-58 18-92 52-99 108Q-104 150-97 204Q-128 184-135 132Q-143 64-110 18Q-74-27-4-31Q70-32 111 14Q144 60 138 132Q131 186 101 208Q108 152 101 112C95 78 74 50 44 40Q10 34-16 6Z',luz:['M-20 0C-66 14-102 50-112 112M-32-12C-84 4-116 46-125 108M22 4C70 18 106 56 116 116M40-10C88 8 120 50 127 108',3.8]},
  flequillo:{nuca:.66,d:'M-117 146Q-137 98-122 54Q-97-6-30-21Q10-29 50-19Q108-2 124 56Q137 100 117 148Q115 118 104 92Q84 96 62 88Q32 98 2 90Q-30 98-60 88Q-84 96-103 92Q-114 118-117 146Z',luz:['M-74 14Q-40-8-6-10M14-8Q52-4 84 20M-92 48q6-18 16-28',4.2]},
  canas:{nuca:.60,corona:.30,calva:'M-108 98C-112 34-70-6 0-7C70-6 112 34 108 98C92 52 54 36 0 36C-54 36-92 52-108 98Z',d:'M-106 146Q-121 141-119 127Q-131 121-124 107Q-133 95-123 84Q-126 68-110 58Q-101 74-101 96Q-101 122-106 146ZM104 148Q119 143 118 129Q130 123 123 109Q132 97 122 86Q125 70 109 60Q100 76 100 98Q100 124 104 148Z',luz:['M-116 78q3 14-1 24M115 80q-3 14 1 24',2.8]}};
const lisa=r=>p('M350 560H730V1180H350Z',`fill="${r.color}" stroke="none"`),cuelloRedondo=r=>p('M468 556Q540 664 612 556Z',relleno(r.piel))+p('M462 554Q540 676 618 554',linea(mezcla(r.color,'#000000',.28),13));

/** Accesorios: se dibujan con la cara, el pelo o las orejas, así que giran, se ocultan y parpadean con ellos. */
const montura=(c,k)=>`M${c-37} 137Q${c-37} 104 ${c} 104Q${c+37} 104 ${c+37} 137Q${c+37} 173 ${c} 173Q${c-37} 173 ${c-37} 137Z`;
export const ACCESORIOS=Object.freeze({
  gafas:{cara:(m,a)=>`<g id="gafas">${[-53,53].map(c=>p(montura(c),`fill="#ffffff" fill-opacity="0.10" stroke="${a.color??'#2d3142'}" stroke-width="5.4"`)).join('')}${p('M-17 132Q0 122 17 132M-90 130L-112 124M90 130L112 124',linea(a.color??'#2d3142',5.4))}</g>`},
  barba:{bajo:(m,a)=>p('M-112 150C-110 214-68 270 2 276C70 270 112 214 114 152C104 190 84 202 58 194Q30 182 2 186Q-28 182-54 194C-82 202-102 190-112 150Z',relleno(a.color??m.pelo.color)+' opacity="0.92"')+p('M-34 213Q2 203 40 212Q38 238 3 241Q-32 238-34 213Z',relleno(mezcla(m.piel,'#8a3f3c',.30)))},
  bigote:{cara:(m,a)=>p('M1 197C-14 187-40 190-52 204C-36 212-14 212 1 203C16 212 38 212 54 204C42 190 16 187 1 197Z',relleno(a.color??m.pelo.color))},
  pecas:{cara:(m,a)=>`<g id="pecas">${[[-84,172],[-70,166],[-60,176],[-76,182],[62,176],[74,166],[86,174],[78,184]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="3" fill="${a.color??mezcla(m.piel,'#8a4436',.5)}" stroke="none" />`).join('')}</g>`},
  arrugas:{cara:(m,a)=>p('M-92 128q-8 8-9 18M94 128q8 8 9 18M-34 70Q0 62 36 70M-26 84Q2 78 28 84M-48 196q-9 10-9 22M52 194q10 10 10 22',linea(mezcla(m.piel,'#7a3f3a',.42),3))},
  pendientes:{oreja:(m,a)=>[[-122,186],[118,184]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="8" fill="${a.color??'#e9c25c'}" stroke="#5b4630" stroke-width="2.6" />`).join('')},
  gorro:{pelo:(m,a)=>p('M-121 74Q-132 22-98-12Q-52-50 2-50Q58-50 102-12Q134 22 123 76Q62 46 2 46Q-60 46-121 74Z',`fill="${a.color??'#c8553d'}"`)+p('M-126 84Q-128 62-118 54Q-60 26 2 26Q62 26 120 56Q130 64 128 86Q62 60 2 60Q-60 60-126 84Z',`fill="${mezcla(a.color??'#c8553d','#ffffff',.22)}"`)},
  diadema:{pelo:(m,a)=>p('M-118 58Q-62-6 2-8Q66-6 120 60L112 74Q62 14 2 12Q-60 14-110 72Z',`fill="${a.color??'#d86a7c'}"`)}
});

/** Torso frontal. Ocupa todo el ancho de la prenda: el cuerpo lo curva. */
/** Corbata (algo floja y ladeada, con su nudo bajo el cuello) e insignia en el pecho izquierdo, si la prenda las pide. */
const corbataInsignia=r=>(r.corbata?p('M524 628L556 628L566 664L540 680L514 664Z',`fill="${r.corbata}"`)+p('M522 676L558 676L582 900L556 952L530 904Z',`fill="${r.corbata}"`)+p('M540 690L552 900',linea(mezcla(r.corbata,'#000000',.35),4)):'')+
  (r.insignia?p('M612 742H690V804Q690 838 651 856Q612 838 612 804Z',`fill="${r.insignia}"`)+p('M628 760H674V800Q674 822 651 834Q628 822 628 800Z',`fill="${mezcla(r.insignia,'#ffffff',.35)}" stroke="none"`):'');
export const ROPAS={
  // Corsé palabra de honor: escote corazón (hombros y escote en piel), costuras verticales de ballena y encaje arriba.
  corse:r=>p('M350 556H730V1180H350Z',`fill="${r.color}" stroke="none"`)+p('M350 556H730V712Q650 660 540 772Q430 660 350 712Z',relleno(r.pielReal??r.piel))+
    p('M350 712Q430 660 540 772Q650 660 730 712',linea(mezcla(r.color,'#000000',.30),7))+p('M356 726Q432 678 540 790Q648 678 724 726',linea(r.detalle??mezcla(r.color,'#ffffff',.6),10))+
    [430,488,540,592,650].map(x=>p(`M${x} ${x===540?800:760}V1170`,linea(mezcla(r.color,'#000000',.16),4))).join('')+p('M372 1000Q540 1060 708 1000',linea(mezcla(r.color,'#000000',.18),5)),
  camisa:r=>p('M350 560H730V1180H350Z',`fill="${r.color}" stroke="none"`)+p('M486 560L540 640L594 560Z',relleno(r.piel))+p('M540 640V1170',linea('#b9b2aa',4))+[700,800,900,1000,1100].map(y=>`<circle cx="551" cy="${y}" r="6" fill="#cfc8bf" stroke="#8d857e" stroke-width="2" />`).join('')+
    p('M486 556L444 590L486 676L540 640Z',`fill="${mezcla(r.color,'#ffffff',.5)}"`)+p('M594 556L636 590L594 676L540 640Z',`fill="${mezcla(r.color,'#ffffff',.5)}"`)+(r.insignia?'':p('M612 770H690V846L651 862L612 846Z',linea('#b9b2aa',4)))+p('M372 840q40 20 74 12M640 960q40 2 70-16M372 1010q50 10 84-4',linea('#cfc6bd',4))+corbataInsignia(r),
  saco:r=>p('M350 560H730V1180H350Z',`fill="${r.color}" stroke="none"`)+p('M452 560L540 1010L628 560Z',relleno(r.camisa))+p('M494 560L540 628L586 560Z',relleno(r.piel))+p('M540 628V1000',linea('#c9c1b7',3.6))+[700,790,880].map(y=>`<circle cx="548" cy="${y}" r="5.4" fill="#d6cfc5" stroke="#968e86" stroke-width="2" />`).join('')+
    p('M494 556L458 586L494 664L540 628Z',`fill="${mezcla(r.camisa,'#ffffff',.5)}"`)+p('M586 556L622 586L586 664L540 628Z',`fill="${mezcla(r.camisa,'#ffffff',.5)}"`)+
    p('M446 556L408 648L440 690L414 722L540 1016L470 640Z',`fill="${mezcla(r.color,'#ffffff',.20)}"`)+p('M634 556L672 648L640 690L666 722L540 1016L610 640Z',`fill="${mezcla(r.color,'#ffffff',.20)}"`)+p('M540 1016L532 1176',linea(TINTA,5))+`<circle cx="520" cy="1052" r="10" fill="${mezcla(r.color,'#5b4630',.6)}" />`+p('M380 1000H452M628 1000H700',linea(mezcla(r.color,'#5b4630',.5),5)),
  camiseta:r=>lisa(r)+[740,850,960].map(y=>p(`M350 ${y}H730V${y+44}H350Z`,relleno(r.detalle??mezcla(r.color,'#ffffff',.6)))).join('')+cuelloRedondo(r),
  deportiva:r=>lisa(r)+p('M350 700L470 560H520L350 780ZM730 700L610 560H560L730 780Z',relleno(r.detalle??'#f2f2ee'))+p('M470 560Q540 700 610 560Z',relleno(r.piel))+p('M464 556Q540 712 616 556',linea(mezcla(r.color,'#000000',.35),12))+p('M552 800L500 900H536L518 990L592 874H552L574 800Z',relleno(r.detalle??'#f2f2ee')),
  sudadera:r=>lisa(r)+p('M392 556Q430 700 540 706Q650 700 688 556L640 556Q612 640 540 646Q468 640 440 556Z',`fill="${mezcla(r.color,'#000000',.14)}"`)+p('M474 556Q540 648 606 556Z',relleno(r.piel))+p('M506 660V800M574 660V786',linea(r.detalle??'#f3ead9',8))+p('M436 950H644L690 1096H390Z',`fill="${mezcla(r.color,'#000000',.10)}"`),
  vestido:r=>lisa(r)+p('M468 556Q540 730 612 556Z',relleno(r.piel))+p('M440 556Q470 690 540 694Q610 690 640 556L612 556Q590 640 540 644Q490 640 468 556Z',relleno(r.detalle??'#fff6ea'))+p('M350 1000H730',linea(mezcla(r.color,'#000000',.3),9))+[[430,770],[650,800],[500,860],[590,900],[420,930],[670,950],[540,790]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="9" fill="${r.detalle??'#fff6ea'}" stroke="none" />`).join(''),
  peto:r=>p('M350 560H730V1180H350Z',`fill="${r.camisa}" stroke="none"`)+cuelloRedondo({...r,color:r.camisa})+p('M428 556L452 760H410V1180H670V760H628L652 556H604L584 742H496L476 556Z',`fill="${r.color}"`)+p('M482 820H598V906Q540 930 482 906Z',`fill="${mezcla(r.color,'#ffffff',.12)}"`)+[464,616].map(x=>`<circle cx="${x}" cy="770" r="13" fill="#e3bd5b" stroke="#5b4630" stroke-width="4" />`).join(''),
  blusa:r=>lisa(r)+p('M462 556Q540 700 618 556L596 556Q540 650 484 556Z',relleno(r.piel))+p('M456 554Q540 716 624 554',linea(mezcla(r.color,'#000000',.25),9))+p('M362 930Q540 960 718 930',linea(mezcla(r.color,'#000000',.22),7))+[[540,760],[540,840]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="7" fill="${r.detalle??mezcla(r.color,'#ffffff',.55)}" stroke="none" />`).join('')+p('M395 940Q540 1000 685 940L700 1180H380Z',`fill="${mezcla(r.color,'#000000',.06)}" stroke="none"`),
  polo:r=>{const cl=mezcla(r.color,'#ffffff',.14);return lisa(r)+p('M496 556L540 612L584 556Z',relleno(r.piel))+p('M528 606H552V724H528Z',`fill="${mezcla(r.color,'#000000',.10)}"`)+[640,690].map(y=>`<circle cx="540" cy="${y}" r="6" fill="${mezcla(r.color,'#ffffff',.6)}" stroke="none" />`).join('')+p('M490 552L446 592L486 654L540 608Z',`fill="${cl}"`)+p('M590 552L634 592L594 654L540 608Z',`fill="${cl}"`)+(r.detalle?p('M612 760l30 0',linea(r.detalle,10)):'');},
  rebeca:r=>lisa(r)+p('M470 556L540 900L610 556Z',relleno(r.camisa))+p('M498 556L540 620L582 556Z',relleno(r.piel))+p('M498 556L462 584L502 652L540 620ZM582 556L618 584L578 652L540 620Z',`fill="${mezcla(r.camisa,'#ffffff',.5)}"`)+p('M454 556L540 912V1176M626 556L540 912',linea(mezcla(r.color,'#000000',.32),13))+[950,1040,1130].map(y=>`<circle cx="520" cy="${y}" r="9" fill="${r.detalle??'#6b4a34'}" stroke="none" />`).join('')+p('M392 1010H470M610 1010H688',linea(mezcla(r.color,'#000000',.30),7))};

/** La espalda de cada prenda: el mismo estampado y el mismo color, con lo que se ve por detrás (cuello, costuras, capucha, tirantes). */
const cuelloAtras=r=>p('M470 556Q540 588 610 556',linea(mezcla(r.color,'#000000',.28),11));
export const ESPALDAS={
  corse:r=>p('M350 556H730V1180H350Z',`fill="${r.color}" stroke="none"`)+p('M350 556H730V700H350Z',relleno(r.pielReal??r.piel))+p('M350 700H730',linea(mezcla(r.color,'#000000',.30),7))+[760,820,880,940,1000,1060].map(y=>p(`M520 ${y}L560 ${y+30}M560 ${y}L520 ${y+30}`,linea(mezcla(r.color,'#000000',.35),4))).join(''),
  camisa:r=>lisa(r)+p('M380 690Q540 720 700 690',linea(mezcla(r.color,'#000000',.20),5))+cuelloAtras(r),
  saco:r=>lisa(r)+p('M540 600V1176',linea(mezcla(r.color,'#000000',.30),5))+cuelloAtras(r),
  camiseta:r=>lisa(r)+[740,850,960].map(y=>p(`M350 ${y}H730V${y+44}H350Z`,relleno(r.detalle??mezcla(r.color,'#ffffff',.6)))).join('')+cuelloAtras(r),
  deportiva:r=>lisa(r)+p('M350 700L470 560H520L350 780ZM730 700L610 560H560L730 780Z',relleno(r.detalle??'#f2f2ee'))+cuelloAtras(r),
  sudadera:r=>lisa(r)+p('M410 556Q420 760 540 790Q660 760 670 556Z',`fill="${mezcla(r.color,'#000000',.16)}"`)+p('M430 556Q440 735 540 760Q640 735 650 556',linea(mezcla(r.color,'#000000',.32),7)),
  vestido:r=>lisa(r)+p('M470 556Q540 640 610 556',linea(mezcla(r.color,'#000000',.3),9))+p('M540 600V990',linea(mezcla(r.color,'#000000',.35),4))+p('M350 1000H730',linea(mezcla(r.color,'#000000',.3),9))+[[430,770],[650,800],[500,860],[590,900],[420,930],[670,950],[540,790]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="9" fill="${r.detalle??'#fff6ea'}" stroke="none" />`).join(''),
  peto:r=>p('M350 560H730V1180H350Z',`fill="${r.camisa}" stroke="none"`)+cuelloAtras({...r,color:r.camisa})+p('M440 556L600 900H650L490 556ZM640 556L480 900H430L590 556Z',`fill="${r.color}"`)+p('M410 900H670V1180H410Z',`fill="${r.color}"`),
  rebeca:r=>lisa(r)+cuelloAtras(r)+p('M392 1010H688',linea(mezcla(r.color,'#000000',.30),7)),
  blusa:r=>lisa(r)+p('M470 556Q540 610 610 556',linea(mezcla(r.color,'#000000',.25),9))+p('M362 930Q540 960 718 930',linea(mezcla(r.color,'#000000',.22),7))+p('M540 600V930',linea(mezcla(r.color,'#000000',.22),4)),
  polo:r=>lisa(r)+p('M468 552Q540 576 612 552L608 566Q540 592 472 566Z',`fill="${mezcla(r.color,'#ffffff',.14)}"`)
};
