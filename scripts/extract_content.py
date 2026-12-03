"""Rebuild canonical Spanish text and artwork from the two supplied PDFs.
Requires PyMuPDF and Pillow. Runtime app has no Python dependency.
"""
import json, re
from pathlib import Path
import pymupdf as fitz
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
doc = fitz.open(ROOT / 'sb_rules_es.pdf')
helper = fitz.open(ROOT / 'sb_helper_es.pdf')
(ROOT / 'src/data').mkdir(parents=True, exist_ok=True)
(ROOT / 'assets').mkdir(exist_ok=True)

def dedupe(text):
    """Collapse a phrase repeated right after itself.

    Both PDFs carry overlapping duplicate text layers in places (for example
    "Mientras tenga al menos 1 ficha de Raza sin usar," twice on one printed
    line, or "intento final final"): the page shows it once, the text has it twice.
    """
    previous = None
    while previous != text:
        previous = text
        text = re.sub(r'\b(\w[^.]{0,80}?\w[,;]?) \1(?=[\s,;.:]|$)', r'\1', text, flags=re.I)
    return text

def blocks(page, indices):
    bs = doc[page - 1].get_text('blocks')
    return dedupe(re.sub(r'\s+', ' ', ' '.join(bs[i][4] for i in indices)).replace('\x07', '').strip())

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

# id, Spanish name, English alias, token value, faction, round race token xref
# (rules PDF, matched by position next to each race's text and checked visually),
# PDF page, exact text blocks, short answer, explicit Decline exception.
races = [
 ('draenei','Draenei','Draenei',7,'Alianza',6194,6,[2],'Conserva la primera baja de cada turno enemigo para redistribuirla.',''),
 ('gnomos','Gnomos','Gnomes',5,'Alianza',6232,6,[5,37],'Un asalto aéreo por turno a cualquier región, con dado de Refuerzos.',''),
 ('enanos','Enanos','Dwarves',5,'Alianza',6178,6,[8],'Conquista Montañas con 2 fichas menos; mínimo 1.',''),
 ('elfos-sangre','Elfos de sangre','Blood Elves',5,'Horda',6186,6,[11],'+1 moneda por cada Región Mágica al final del turno.',''),
 ('etereos','Etéreos','Ethereals',5,'Neutral',6190,6,[30],'Roba un Artefacto adyacente o conquista un Lugar adyacente con 2 fichas menos.',''),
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
def image(art_doc, art_xref):
    """Embedded image with its soft mask applied, so transparency is preserved."""
    pix = fitz.Pixmap(art_doc,art_xref)
    image_info = next((x for p in art_doc for x in p.get_images() if x[0]==art_xref),None)
    if image_info and image_info[1]: pix = fitz.Pixmap(pix,fitz.Pixmap(art_doc,image_info[1]))
    return pix
def save_icon(art_doc, art_xref, folder, name, source, page, size):
    """Small UI icon: downscaled to fit `size` px (2x of its largest display size)."""
    pic = image(art_doc, art_xref).pil_image()
    pic.thumbnail((size, size))
    (ROOT/'assets'/folder).mkdir(exist_ok=True)
    pic.save(ROOT/'assets'/folder/f'{name}.webp', quality=90)
    asset_manifest.append(dict(file=f'{folder}/{name}.webp',source=source,pdfPage=page,xref=art_xref))
    return f'assets/{folder}/{name}.webp'
def add(id,name,alias,kind,value,faction,xref,page,indices,summary,decline=''):
    if id in helper_art:
        art_doc, art_xref, art_source, art_page = helper, helper_art[id], 'sb_helper_es.pdf', 2
    else:
        art_doc, art_xref, art_source, art_page = doc, xref, 'sb_rules_es.pdf', page
    pix = image(art_doc,art_xref)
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

# --- Player aid, page 1 (sb_helper_es.pdf): turn summary, artifacts, places, terrain.
aid_blocks = helper[0].get_text('blocks')
def aid(*indices):
    text = ' '.join(aid_blocks[i][4] for i in indices)
    text = text.replace('\x07', '').replace('\xa0', ' ')
    return dedupe(re.sub(r'\s+', ' ', re.sub(r'[◆●]', ' ', text)).strip())
def after_label(text):
    """Drop a leading 'Label:' (the label is stored separately)."""
    return re.sub(r'^[^:]{1,40}:\s*', '', text).strip()

# Artifact and place cards use the aid's shorter wording; the full rule stays in `text`.
aid_titles = {
    'agonia-escarcha': 'Agonía de Escarcha', 'cenizas-alar': "Cenizas de Al'ar",
    'corazon-azeroth': 'Corazón de Azeroth', 'egida-aggramar': 'Égida de Aggramar',
    'martillo-maldito': 'Martillo Maldito', 'angel-resurreccion': 'Ángel de la Resurrección',
    'campo-batalla': 'Campo de batalla', 'capilla-luz': 'Capilla de la Esperanza de la Luz',
    'karazhan': 'Karazhan', 'portal-oscuro': 'Portal Oscuro',
    'pozo-eternidad': 'Pozo de la Eternidad', 'roca-encuentro': 'Roca de encuentro',
}
cards = aid(*range(42, 52))
starts = sorted((cards.index(title), id, title) for id, title in aid_titles.items())
for n, (start, id, title) in enumerate(starts):
    end = starts[n + 1][0] if n + 1 < len(starts) else len(cards)
    next(e for e in entities if e['id'] == id)['aid'] = cards[start + len(title):end].strip()

# Races and powers: page 2 of the aid has one block per card, starting with its
# name. That wording sits between our short summary and the full rulebook text.
helper_cards = [' '.join(re.sub(r'[◆●\x07]', ' ', b[4]).split()) for b in helper[1].get_text('blocks')]
for e in entities:
    if e['kind'] not in ('race', 'power'):
        continue
    block = next((c for c in helper_cards if c.lower().startswith(e['name'].lower() + ' ')), None)
    assert block, f"no aid text for {e['id']}"
    e['aid'] = dedupe(block[len(e['name']):].strip())

conquest_final, minimum = aid(11).split('1 ficha como mínimo:')
# Each point: short answer written for the table (`summary`), the aid's original
# wording (`text`, shown in its detail) and the rulebook topic it expands on (`rule`).
def point(id, summary, text, rule, label=None):
    return dict(id=id, **({'label': label} if label else {}), summary=summary, text=text, rule=rule)
turn = dict(
    source='sb_helper_es.pdf', pdfPage=1,
    intro=point('partida',
        'Empieza quien jugó a un videojuego más recientemente; se sigue en el sentido del reloj. '
        'Al llegar el marcador a la última casilla de turnos, gana quien tenga más monedas (empate: más fichas de Raza).',
        aid(0).split('I. EL PRIMER TURNO')[0].strip(), 'fin', 'Partida'),
    first=dict(title='El primer turno', steps=[
        dict(title='Elige una combinación', page='4', rule='elegir', points=[
            point('pagar', 'Paga 1 moneda por cada combinación por encima de la elegida.', aid(1, 2), 'coste-mercado'),
            point('recoger', 'Llévate la combinación y las monedas que tenga encima.', aid(3, 4), 'coste-mercado'),
            point('fichas', 'Recibes tantas fichas como Raza + Poder.', aid(5, 6), 'elegir'),
        ]),
        dict(title='Conquista Regiones', page='5', rule='conquista', points=[
            point('primera-conquista', 'Entra por una Región de entrada (ancla) de cualquier isla, salvo que tu raza o poder diga otra cosa.',
                  after_label(aid(8)), 'primera-conquista', 'Primera conquista'),
            point('siguientes', 'Adyacente a tus regiones o una entrada. Coste: 2 fichas + 1 por cada ficha o defensa en la región; +1 si es una entrada no adyacente.',
                  after_label(aid(9, 10)), 'siguientes', 'Siguientes conquistas'),
            point('perdidas', 'El defensor pierde 1 ficha y recupera las demás al final de tu turno.',
                  after_label(aid(9, 10)), 'perdidas', 'Defensor'),
            point('final', 'Elige la región y, si hace falta, tira el dado de Refuerzos: cada punto vale 1 ficha.',
                  after_label(conquest_final), 'final', 'Conquista final'),
            point('minimo', 'Siempre usas al menos 1 ficha, aunque te descuenten fichas.',
                  minimum.strip(), 'conquista', '1 ficha como mínimo'),
            point('redistribucion', 'Reparte tus fichas dejando al menos 1 por región. Los rivales recolocan las que tengan en mano.',
                  after_label(aid(12)), 'redistribucion', 'Redistribución de Tropas'),
        ]),
        dict(title='Gana Monedas de Victoria', page='7', rule='puntuacion', lead='Al final del turno', points=[
            point('regiones', '+1 por cada región ocupada, Activa o en Declive.', aid(14, 15), 'puntuacion'),
            point('bonos', 'Suma lo que den tu raza (normalmente solo la Activa), poder, artefactos y lugares.', aid(16, 17), 'puntuacion'),
            point('faccion', '+1 por cada raza de la Facción contraria que hayas derrotado este turno.', aid(18, 19), 'faccion'),
            point('secreto', 'Tus monedas son secretas.', aid(20), 'puntuacion'),
        ]),
    ]),
    next=dict(title='Siguientes turnos', lead='Elige una opción', options=[
        dict(title='Expandir tus dominios', page='8', rule='preparar', points=[
            point('preparar', 'Deja 1 ficha por región y recoge el resto. Puedes abandonar regiones, pero dejan de puntuar.',
                  after_label(aid(22)), 'preparar', 'Preparar Tropas'),
            point('conquistar', 'Conquista como en el primer turno.', after_label(aid(23)), 'siguientes', 'Conquista'),
        ]),
        dict(title='Entrar en Declive', page='8', rule='declive', points=[
            point('girar', 'Gira el marcador de Raza y descarta el Poder, salvo que funcione en Declive.', aid(25), 'declive'),
            point('fichas-declive', 'Deja 1 ficha girada por región y descarta las demás.', aid(26), 'declive'),
            point('anterior', 'Si ya tenías una raza en Declive, retírala; su marcador va al fondo de la pila.', aid(27), 'declive'),
            point('siguiente', 'En tu siguiente turno eliges combinación como en el primero.', aid(28), 'elegir'),
        ]),
    ], outro=point('puntuar', 'Hagas lo que hagas, al final del turno ganas monedas.', aid(29), 'puntuacion')),
)
# Terrain tiles and map symbols. `match` is a regular expression run against the
# accent-free, lower-case name, summary and aid text of each entity to list what uses it.
terrains = [
    ('labranza', 'Tierras de labranza', 1164, r'labranza'),
    ('bosques', 'Bosques', 1170, r'bosque'),
    ('colinas', 'Colinas', 1172, r'colina'),
    ('pantanos', 'Pantanos', 1174, r'pantano'),
    ('montanas', 'Montañas', 1195, r'montana'),
    ('mares', 'Mares y Lagos', 1176, r'\b(mar|mares|lagos?)\b'),
]
# Map symbols also carry a short explanation written for the table.
symbols = [
    ('cavernas', 'Cavernas', 1193, r'caverna', 'Región con Caverna.'),
    ('magia', 'Magia', 1189, r'magic', 'Región Mágica.'),
    ('entrada', 'Región de entrada', 1185, r'entrada', 'El ancla marca por dónde se entra a cada isla. Conquistar una entrada no adyacente cuesta +1 ficha.'),
]
board = dict(
    terrains=[dict(id=id, name=name, image=save_icon(helper, xref, 'terrain', id, 'sb_helper_es.pdf', 1, 240), match=match)
              for id, name, xref, match in terrains],
    symbols=[dict(id=id, name=name, summary=summary, image=save_icon(helper, xref, 'icons', id, 'sb_helper_es.pdf', 1, 64), match=match)
             for id, name, xref, match, summary in symbols],
    artifactIcon=save_icon(helper, 1177, 'icons', 'artefacto', 'sb_helper_es.pdf', 1, 64),
    placeIcon=save_icon(helper, 1212, 'icons', 'lugar', 'sb_helper_es.pdf', 1, 64),
    # Reinforcement die (rules p. 2), shown inline next to "dado de Refuerzos".
    dieIcon=save_icon(doc, 1821, 'icons', 'dado', 'sb_rules_es.pdf', 2, 64),
)
# Special tokens of some races and powers (rules p. 2, game components), shown
# inline in front of their name in summaries (see src/game/glyphs.js).
race_tokens = [
    ('objetivo-militar', 1906), ('muro-fuegos-fatuos', 1899), ('torre-vigilancia', 1905),
    ('fuerte', 1902), ('armonia', 1904), ('campeon', 1900), ('bestia', 1901), ('bomba', 1903),
]
for token_id, xref in race_tokens:
    save_icon(doc, xref, 'tokens', token_id, 'sb_rules_es.pdf', 2, 64)
(ROOT/'src/data/aid.json').write_text(json.dumps(dict(turn=turn, board=board),ensure_ascii=False,indent=2),encoding='utf-8',newline='\n')

(ROOT/'src/data/entities.json').write_text(json.dumps(entities,ensure_ascii=False,indent=2),encoding='utf-8',newline='\n')
# Cover illustration and logo are crops of the supplied cover, without generated imagery.
cover=doc[0]
(ROOT/'assets/branding').mkdir(exist_ok=True)
cover.get_pixmap(matrix=fitz.Matrix(1.6,1.6),clip=fitz.Rect(0,420,595,735)).pil_save(ROOT/'assets/branding/hero.webp')
cover.get_pixmap(matrix=fitz.Matrix(1,1),clip=fitz.Rect(25,38,557,252)).pil_save(ROOT/'assets/branding/logo.webp')
# App icon (home screen, browser tab): the orc's head from the cover, square.
ICON_CROP = fitz.Rect(222,492,322,592)
icon = cover.get_pixmap(matrix=fitz.Matrix(6,6),clip=ICON_CROP).pil_image()
for size in (512, 192, 180, 32):
    icon.resize((size, size), Image.LANCZOS).save(ROOT/f'assets/branding/icon-{size}.png', optimize=True)
asset_manifest.extend([dict(file='branding/hero.webp',source='sb_rules_es.pdf',pdfPage=1,crop=[0,420,595,735]),dict(file='branding/logo.webp',source='sb_rules_es.pdf',pdfPage=1,crop=[25,38,557,252])])
asset_manifest.extend(dict(file=f'branding/icon-{size}.png',source='sb_rules_es.pdf',pdfPage=1,crop=[222,492,322,592]) for size in (512, 192, 180, 32))
# Faction banners (rules p. 4) and a blank token disc (helper p. 1) for the UI chips.
save_icon(doc,2460,'icons','alianza','sb_rules_es.pdf',4,64)
save_icon(doc,2466,'icons','horda','sb_rules_es.pdf',4,64)
save_icon(helper,1158,'icons','ficha','sb_helper_es.pdf',1,64)
(ROOT/'assets/manifest.json').write_text(json.dumps(asset_manifest,ensure_ascii=False,indent=2),encoding='utf-8',newline='\n')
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
 ('faccion','Bonificación por Facción','Faction alliance horde bonus',4,'7',list(range(4,11)),'+1 moneda por cada raza distinta de la Facción contraria derrotada; la Activa y la en Declive de un mismo jugador cuentan por separado. Las Neutrales no dan ni reciben este bono.',['orcos','campo-batalla']),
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
(ROOT/'src/data/rules.json').write_text(json.dumps(rules,ensure_ascii=False,indent=2),encoding='utf-8',newline='\n')
