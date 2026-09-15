"""Rebuild canonical Spanish text and artwork from the two supplied PDFs.
Requires PyMuPDF and Pillow. Runtime app has no Python dependency.
"""
import json, re
from pathlib import Path
import pymupdf as fitz

ROOT = Path(__file__).resolve().parent.parent
doc = fitz.open(ROOT / 'sb_rules_es.pdf')
helper = fitz.open(ROOT / 'sb_helper_es.pdf')
(ROOT / 'src/data').mkdir(parents=True, exist_ok=True)
(ROOT / 'assets').mkdir(exist_ok=True)

def blocks(page, indices):
    bs = doc[page - 1].get_text('blocks')
    return re.sub(r'\s+', ' ', ' '.join(bs[i][4] for i in indices)).replace('\x07', '').strip()

# Full-card artwork (art + name banner + value), higher resolution than the
# rules PDF's isolated circle crops. Xrefs from sb_helper_es.pdf page 2.
helper_art = {
    'draenei': 412, 'gnomos': 422, 'nagas': 398, 'orcos': 426,
    'elfos-noche': 397, 'goblins': 396, 'elfos-sangre': 427, 'pandaren': 392,
    'huargen': 395, 'enanos': 425, 'renegados': 423, 'etereos': 424,
    'humanos': 400, 'tauren': 393, 'kobolds': 399, 'trols': 394,
    'granjeros': 415, 'magos-portal': 414, 'acuartelados': 409, 'defensivos': 410,
    'herboristas': 416, 'mineros': 417, 'arqueologos': 408, 'enfurecidos': 407,
    'herreros': 404, 'montaraces': 403, 'caminalodos': 421, 'exploradores': 420,
    'intimidadores': 413, 'navegantes': 411, 'campeones': 401, 'maestros-batalla': 406,
    'pescadores': 405, 'pantanos': 419, 'forestales': 418, 'maestros-bestias': 402,
}

# id, Spanish name, English alias, token value, faction, artwork xref,
# PDF page, exact text blocks, short answer, explicit Decline exception.
races = [
 ('draenei','Draenei','Draenei',7,'Alianza',6190,6,[2],'Conserva la primera baja de cada turno enemigo para redistribuirla.',''),
 ('gnomos','Gnomos','Gnomes',5,'Alianza',6186,6,[5,37],'Un asalto aéreo por turno a cualquier región, con dado de Refuerzos.',''),
 ('enanos','Enanos','Dwarves',5,'Alianza',6178,6,[8],'Conquista Montañas con 2 fichas menos; mínimo 1.',''),
 ('elfos-sangre','Elfos de sangre','Blood Elves',5,'Horda',6194,6,[11],'+1 moneda por cada Región Mágica al final del turno.',''),
 ('etereos','Etéreos','Ethereals',5,'Neutral',6232,6,[30],'Roba un Artefacto adyacente o conquista un Lugar adyacente con 2 fichas menos.',''),
 ('goblins','Goblins','Goblins',6,'Horda',6198,6,[33],'Coloca Bombas en regiones adyacentes ocupadas por Razas Activas enemigas.','Al entrar en Declive, revela las Bombas colocadas el turno anterior y aplica su efecto. No coloca nuevas Bombas.'),
 ('humanos','Humanos','Humans',5,'Alianza',6203,6,[36],'Coloca 2 Objetivos militares que recompensan las conquistas de razas ajenas a la Horda.',''),
 ('elfos-noche','Elfos de la noche','Night Elves',4,'Alianza',6220,6,[48],'Bosques: conquista con 1 ficha menos y coloca un Muro de fuegos fatuos.','Los Muros de fuegos fatuos ya colocados dan +1 defensa. Se retiran si su región se conquista o queda vacía.'),
 ('huargen','Huargen','Worgen',5,'Alianza',6228,6,[51],'Elige: gana 2 monedas o paga 1 para conquistar con 1 ficha menos.',''),
 ('renegados','Renegados','Forsaken',6,'Horda',8858,7,[32],'Por cada baja provocada, paga 1 moneda para reclutar un Renegado antes de redistribuir.',''),
 ('kobolds','Kóbolds','Kobolds',6,'Neutral',8908,7,[35],'Las Cavernas se consideran adyacentes; puedes entrar por ellas sin coste de viaje.',''),
 ('nagas','Nagas','Naga',6,'Neutral',8862,7,[39],'Conquista Mares y Lagos y puede empezar en ellos.','Permanece en las Regiones de Mar y Lago al entrar en Declive.'),
 ('orcos','Orcos','Orcs',6,'Horda',8915,7,[43],'+1 moneda por cada región de la Alianza conquistada, además del bono de Facción.',''),
 ('pandaren','Pandaren','Pandaren',5,'Neutral',8921,7,[46,52],'Entrega Armonía a los rivales no atacados: deben pagar 2 monedas antes de atacarte.',''),
 ('trols','Trols','Trolls',6,'Horda',8926,7,[48],'Conquista regiones ocupadas con 1 ficha menos; mínimo 1.',''),
 ('tauren','Tauren','Tauren',11,'Horda',8930,7,[51],'Necesita al menos 2 fichas para conquistar u ocupar cada región.','Deja 2 fichas de Tauren en cada región al entrar en Declive, en lugar de 1.'),
]
powers = [
 ('acuartelados','Acuartelados','Garrisoned',3,8873,[23,24,25,26],'+1 defensa por Fuerte; hasta 10 Fuertes, uno por región.','Los Fuertes existentes permanecen y dan +1 defensa. Se retiran si la región se conquista o queda vacía; no se construyen nuevos.'),
 ('arqueologos','Arqueólogos','Archaeologists',5,8909,[27],'+1 moneda por cada Artefacto y Lugar legendario controlado.',''),
 ('caminalodos','Caminalodos','Swamp Walkers',4,8911,[28],'+1 moneda por cada Pantano controlado.',''),
 ('campeones','Campeones','Championing',5,8875,[29,0],'Una conquista adyacente gratis por turno con el Campeón. Rescate: 1 moneda.',''),
 ('pantanos','De los pantanos','Marshdwelling',4,8890,[1],'El rival paga 1 moneda antes de conquistar uno de tus Pantanos.','Los rivales siguen pagando 1 moneda antes de conquistar un Pantano ocupado por esta raza.'),
 ('defensivos','Defensivos','Defensive',5,8877,[2],'Torres inmunes en Tierras de labranza donde domines más regiones vecinas.',''),
 ('enfurecidos','Enfurecidos','Enraged',4,8869,[3],'Conquista contra 2 o más fichas: gana tantas monedas como fichas defensoras.',''),
 ('exploradores','Exploradores','Explorers',4,8870,[4],'+1 moneda por cada tablero donde ocupes al menos una región.',''),
 ('forestales','Forestales','Foresters',4,8887,[5],'+1 moneda por cada Bosque controlado.',''),
 ('granjeros','Granjeros','Farmers',4,8881,[6],'+1 moneda por cada Tierra de labranza controlada.',''),
 ('herboristas','Herboristas','Herbalists',4,8884,[7],'+1 moneda por cada Colina controlada.',''),
 ('herreros','Herreros','Blacksmiths',4,8868,[8],'Todas las conquistas cuestan 1 ficha menos; mínimo 1.',''),
 ('intimidadores','Intimidadores','Intimidating',4,8893,[9,10,11,12,13],'Hasta 3 veces por turno, desplaza una ficha enemiga de una región adyacente.',''),
 ('maestros-batalla','Maestros de batalla','Battle Masters',5,8867,[14],'+1 moneda por cada región ocupada que conquistes.',''),
 ('maestros-bestias','Maestros de bestias','Beast Masters',4,8871,[15],'Renueva tus Bestias al empezar: una por cada Colina controlada.',''),
 ('magos-portal','Magos de portal','Portal Mages',5,8903,[16],'Intercambia fichas entre dos Regiones Mágicas, hasta 2 veces por turno.',''),
 ('mineros','Mineros','Miners',4,8898,[17],'+1 moneda por cada Caverna controlada.',''),
 ('montaraces','Montaraces','Mountaineers',4,8904,[18],'+1 moneda por cada Montaña controlada.',''),
 ('navegantes','Navegantes','Seafaring',5,8894,[19],'No paga la ficha adicional de viaje por una entrada no adyacente.',''),
 ('pescadores','Pescadores','Fishermen',3,8895,[20],'+1 moneda por cada región controlada junto a un Mar o Lago.',''),
]
items = [
 ('agonia-escarcha','Agonía de Escarcha','Frostmourne','artifact',9400,7,'Una vez por turno, conquista una región con 2 fichas menos; mínimo 1.'),
 ('cenizas-alar',"Cenizas de Al’ar",'Ashes of Alar','artifact',9398,8,'Una vez por turno, conquista cualquier región como si fuera adyacente.'),
 ('corazon-azeroth','Corazón de Azeroth','Heart of Azeroth','artifact',9434,9,'Cobra 1 moneda a cada rival con una Raza Activa junto al Corazón.'),
 ('egida-aggramar','Égida de Aggramar','Aegis of Aggramar','artifact',9438,10,'Protege una región: el rival debe pagar 2 monedas para atacar o usar poderes.'),
 ('martillo-maldito','Martillo Maldito','Doomhammer','artifact',9399,11,'Una vez por turno, conquista cualquier región con 1 ficha pagando 2 monedas.'),
 ('angel-resurreccion','Ángel de la Resurrección','Spirit Healer','place',9396,12,'Recibe 1 ficha adicional durante la redistribución, si quedan en la bandeja.'),
 ('campo-batalla','Campo de batalla','Battleground','place',9435,13,'Permite cobrar el bono de Facción una segunda vez por cada raza.'),
 ('capilla-luz','Capilla de la Esperanza de la Luz',"Lights Hope Chapel",'place',9394,14,'Tu raza no pierde fichas al ser atacada, incluso cuando pierde la Capilla.'),
 ('karazhan','Karazhan','Karazhan','place',9437,15,'+1 moneda por cada otra región del mismo terreno que Karazhan.'),
 ('portal-oscuro','Portal Oscuro','Dark Portal','place',9436,16,'+2 monedas al final del turno.'),
 ('pozo-eternidad','Pozo de la Eternidad','Well of Eternity','place',9397,17,'+2 monedas para la raza con más regiones adyacentes; también en Declive. Empate: ninguna.'),
 ('roca-encuentro','Roca de encuentro','Meeting Stone','place',9395,18,'No pagas la ficha adicional de viaje al conquistar entradas no adyacentes.'),
]

entities = []
asset_manifest = []
def add(id,name,alias,kind,value,faction,xref,page,indices,summary,decline=''):
    if id in helper_art:
        art_doc, art_xref, art_source, art_page = helper, helper_art[id], 'sb_helper_es.pdf', 2
    else:
        art_doc, art_xref, art_source, art_page = doc, xref, 'sb_rules_es.pdf', page
    pix = fitz.Pixmap(art_doc,art_xref)
    image_info = next((x for p in art_doc for x in p.get_images() if x[0]==art_xref),None)
    if image_info and image_info[1]: pix = fitz.Pixmap(pix,fitz.Pixmap(art_doc,image_info[1]))
    folder={'race':'races','power':'powers','artifact':'artifacts','place':'places'}[kind]
    target=ROOT/'assets'/folder
    target.mkdir(exist_ok=True)
    pix.pil_save(target/f'{id}.webp')
    asset_manifest.append(dict(file=f'{folder}/{id}.webp',source=art_source,pdfPage=art_page,xref=art_xref))
    text = blocks(page,indices)
    if id=='pandaren': text = text.replace('ese 6 turno.', 'ese turno.')
    if kind!='race':
        # Remove the printed heading, retaining the original rule body.
        original_name = "Cenizas de Al'ar" if id=='cenizas-alar' else name
        text = re.sub('^'+re.escape(original_name), '', text, flags=re.I).strip()
    entities.append(dict(id=id,name=name,alias=alias,kind=kind,value=value,faction=faction,image=f'assets/{folder}/{id}.webp',sourcePage=page,printedPage=('10–11' if page==6 else '12–13' if page==7 else '14–15'),text=text,summary=summary,decline=decline))
for id,n,a,v,f,x,p,b,s,d in races: add(id,n,a,'race',v,f,x,p,b,s,d)
for id,n,a,v,x,b,s,d in powers: add(id,n,a,'power',v,'',x,7,b,s,d)
for id,n,a,k,x,b,s in items: add(id,n,a,k,None,'',x,8,[b],s,'Puede ganar las 2 monedas por mayoría de regiones adyacentes, también en Declive.' if id=='pozo-eternidad' else '')

(ROOT/'src/data/entities.json').write_text(json.dumps(entities,ensure_ascii=False,indent=2),encoding='utf-8')
# Cover illustration and logo are crops of the supplied cover, without generated imagery.
cover=doc[0]
(ROOT/'assets/branding').mkdir(exist_ok=True)
cover.get_pixmap(matrix=fitz.Matrix(1.6,1.6),clip=fitz.Rect(0,420,595,735)).pil_save(ROOT/'assets/branding/hero.webp')
cover.get_pixmap(matrix=fitz.Matrix(1,1),clip=fitz.Rect(25,38,557,252)).pil_save(ROOT/'assets/branding/logo.webp')
asset_manifest.extend([dict(file='branding/hero.webp',source='sb_rules_es.pdf',pdfPage=1,crop=[0,420,595,735]),dict(file='branding/logo.webp',source='sb_rules_es.pdf',pdfPage=1,crop=[25,38,557,252])])
(ROOT/'assets/manifest.json').write_text(json.dumps(asset_manifest,ensure_ascii=False,indent=2),encoding='utf-8')
print(f'Extracted {len(entities)} canonical entities and original images.')

topics = [
 ('elegir','Elegir Raza y Poder','Choosing race power tokens',3,'4',list(range(34,44))+[0],'Elige una de las 6 combinaciones visibles. Recibe tantas fichas como la suma de Raza + Poder.',['coste-mercado','renegados']),
 ('coste-mercado','Coste del mercado','Market cost coins',3,'4',[39,40,0],'La primera es gratis. Deja 1 moneda en cada combinación superior y recoge las monedas de la elegida.',['elegir']),
 ('primera-conquista','Primera conquista','First conquest entry island',3,'5',[4],'Entra por una región con ancla en cualquier isla: normalmente 2 fichas + 1 por viaje, más defensas.',['nagas','kobolds','navegantes','conquista']),
 ('conquista','Coste de conquista','Conquest cost defense occupied region',3,'5',list(range(6,17)),'2 fichas + defensores + Montaña, Fuerte o Muro; +1 por entrada no adyacente. Siempre al menos 1 ficha.',['montana','enanos','herreros','tauren','trols']),
 ('perdidas','Pérdidas enemigas y retiradas','Enemy losses retreat',3,'5',list(range(18,23)),'El defensor descarta 1 ficha y guarda las demás para redistribuirlas al final del turno del atacante.',['draenei','capilla-luz','redistribucion']),
 ('siguientes','Siguientes conquistas','Subsequent conquest adjacency',4,'6',list(range(14,21)),'Conquista una región adyacente o una entrada; esta última cuesta +1 ficha si no es adyacente.',['primera-conquista','cenizas-alar']),
 ('final','Conquista final y dado de Refuerzos','Final conquest reinforcement die',4,'6',list(range(23,29)),'Elige una región antes de tirar. Debes tener al menos 1 ficha y necesitar como máximo 3 más. El intento termina tus conquistas.',['gnomos','redistribucion']),
 ('redistribucion','Redistribución de Tropas','Redistribution redeployment',4,'6',[30],'Al terminar las conquistas, redistribuye entre tus regiones, dejando al menos 1 ficha en cada una (2 para Tauren).',['perdidas','tauren','renegados','angel-resurreccion']),
 ('puntuacion','Ganar Monedas de Victoria','Scoring victory points',4,'7',[1],'Gana 1 moneda por región ocupada, más los beneficios aplicables de raza, poder, artefactos, lugares y Facción.',['faccion','puntuacion-declive']),
 ('faccion','Bonificación por Facción','Faction alliance horde bonus',4,'7',list(range(4,11)),'+1 moneda por cada raza distinta de la Facción contraria derrotada. Las Neutrales no dan ni reciben este bono.',['orcos','campo-batalla']),
 ('declive','Entrar en Declive','Decline declined race',5,'8–9',[30,31,32,1,2,3,4,5,6],'Reemplaza tu anterior raza en Declive, descarta el poder salvo excepción y deja 1 ficha por región. No conquistas ese turno.',['puntuacion-declive','acuartelados','pantanos','elfos-noche','tauren','goblins','nagas']),
 ('puntuacion-declive','Puntuación en Declive','Declined scoring',5,'8',[11,12,13],'Cada región de tu raza en Declive da 1 moneda. Solo se aplican los beneficios que indiquen expresamente que sobreviven.',['declive','pozo-eternidad']),
 ('preparar','Preparar Tropas y abandonar regiones','Ready troops abandon region',5,'8',[22,23,24,28],'Recoge tus fichas dejando 1 por región, o abandona regiones. Si abandonas todas, vuelve a aplicar Primera conquista.',['primera-conquista','tauren']),
 ('artefactos','Artefactos','Artifact control',8,'14',[1,2,3,5,6],'Se revelan al conquistar su región, se usan inmediatamente y quedan donde se usaron por última vez. No benefician al Declive salvo excepción.',['etereos','agonia-escarcha','arqueologos']),
 ('lugares','Lugares legendarios','Legendary places control',8,'14',[1,2,4,5,6],'Permanecen en su región y cambian de controlador al conquistarla. El Pozo de la Eternidad tiene reglas propias.',['pozo-eternidad','portal-oscuro','arqueologos']),
 ('fin','Fin de la partida','End game rounds tie',5,'9',[8],'Jugad la última ronda completa: 10 rondas con 2–3 jugadores, 9 con 4 o 8 con 5. Gana quien tenga más monedas; empate: más fichas en el mapa.',['puntuacion']),
 ('montana','Montañas y defensa','Mountain defense',3,'5',[6,7,8,9],'Cada Montaña añade 1 ficha al coste de conquista y permanece en su región.',['conquista','enanos','montaraces']),
 ('ocupada','¿Qué es una región ocupada?','Occupied region empty murloc',6,'10',[27],'Contiene al menos una ficha de Raza o Múrloc. Una Montaña, Artefacto o Lugar por sí solo no hace que esté ocupada.',['trols','maestros-batalla','conquista']),
]
rules=[]
for id,n,a,p,printed,b,s,related in topics:
    rules.append(dict(id=id,name=n,alias=a,kind='rule',sourcePage=p,printedPage=printed,text=blocks(p,b),summary=s,related=related))
(ROOT/'src/data/rules.json').write_text(json.dumps(rules,ensure_ascii=False,indent=2),encoding='utf-8')
