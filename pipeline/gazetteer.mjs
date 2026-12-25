// Small hand-made gazetteer. Matching is case-sensitive and whole-word.
// Country line: ISO2|names (first is the display name)|lat|lon|region
// Names that are also common words or people's names (Georgia, Jordan, Chad, Turkey, Guinea...)
// are only accepted after a word like "in" or "from": see STRICT.

import { sentences } from './text.mjs';

const COUNTRIES = `
DZ|Algeria,Argelia|28|3|Africa
AO|Angola|-12.5|18.5|Africa
BJ|Benin|9.5|2.25|Africa
BW|Botswana|-22|24|Africa
BF|Burkina Faso|13|-2|Africa
BI|Burundi|-3.5|30|Africa
CM|Cameroon|6|12|Africa
CV|Cape Verde,Cabo Verde|16|-24|Africa
CF|Central African Republic|7|21|Africa
TD|Chad|15|19|Africa
KM|Comoros|-12.2|44.25|Africa
CD|Democratic Republic of the Congo,Democratic Republic of Congo,DR Congo,DRC|-2.5|23.5|Africa
CG|Republic of the Congo,Republic of Congo|-1|15|Africa
DJ|Djibouti|11.5|43|Africa
EG|Egypt,Egipto,Egito|27|30|Africa
GQ|Equatorial Guinea|2|10|Africa
ER|Eritrea|15|39|Africa
SZ|Eswatini|-26.5|31.5|Africa
ET|Ethiopia,Etiopía,Etiópia|8|38|Africa
GA|Gabon|-1|11.75|Africa
GM|The Gambia,Gambia|13.5|-16.5|Africa
GH|Ghana,Gana|8|-2|Africa
GN|Guinea|11|-10|Africa
GW|Guinea-Bissau|12|-15|Africa
CI|Ivory Coast,Côte d'Ivoire,Côte d’Ivoire|8|-5|Africa
KE|Kenya,Kenia,Quênia|1|38|Africa
LS|Lesotho|-29.5|28.5|Africa
LR|Liberia|6.5|-9.5|Africa
LY|Libya|25|17|Africa
MG|Madagascar|-20|47|Africa
MW|Malawi|-13.5|34|Africa
ML|Mali|17|-4|Africa
MR|Mauritania|20|-12|Africa
MU|Mauritius|-20.3|57.5|Africa
MA|Morocco,Marruecos,Marrocos|32|-5|Africa
MZ|Mozambique,Moçambique|-18.25|35|Africa
NA|Namibia|-22|17|Africa
NE|Niger|16|8|Africa
NG|Nigeria,Nigéria|10|8|Africa
RW|Rwanda,Ruanda|-2|30|Africa
ST|São Tomé and Príncipe|1|7|Africa
SN|Senegal|14|-14|Africa
SC|Seychelles|-4.6|55.5|Africa
SL|Sierra Leone|8.5|-11.5|Africa
SO|Somalia|10|49|Africa
ZA|South Africa,Sudáfrica,África do Sul|-29|24|Africa
SS|South Sudan|7|30|Africa
SD|Sudan|15|30|Africa
TZ|Tanzania,Tanzânia,Zanzibar|-6|35|Africa
TG|Togo|8|1.2|Africa
TN|Tunisia,Túnez|34|9|Africa
UG|Uganda|1|32|Africa
ZM|Zambia,Zâmbia|-15|30|Africa
ZW|Zimbabwe|-20|30|Africa
AF|Afghanistan,Afganistán,Afeganistão|33|65|Asia
AM|Armenia|40|45|Asia
AZ|Azerbaijan|40.5|47.5|Asia
BD|Bangladesh|24|90|Asia
BT|Bhutan|27.5|90.5|Asia
BN|Brunei|4.5|114.7|Asia
KH|Cambodia,Camboya|13|105|Asia
CN|China|35|105|Asia
IN|India,Índia|20|77|Asia
ID|Indonesia,Indonésia|-5|120|Asia
JP|Japan,Japón,Japão|36|138|Asia
KZ|Kazakhstan|48|68|Asia
KG|Kyrgyzstan|41|75|Asia
LA|Laos|18|105|Asia
MY|Malaysia|2.5|112.5|Asia
MV|Maldives|3.25|73|Asia
MN|Mongolia|46|105|Asia
MM|Myanmar|22|98|Asia
NP|Nepal|28|84|Asia
KP|North Korea|40|127|Asia
PK|Pakistan|30|70|Asia
PH|Philippines,Filipinas|13|122|Asia
SG|Singapore,Singapur,Singapura|1.35|103.8|Asia
KR|South Korea,Corea del Sur,Coreia do Sul|37|127.5|Asia
LK|Sri Lanka|7|81|Asia
TW|Taiwan|23.5|121|Asia
TJ|Tajikistan|39|71|Asia
TH|Thailand,Tailandia,Tailândia|15|100|Asia
TL|Timor-Leste,East Timor|-8.8|125.9|Asia
TM|Turkmenistan|40|60|Asia
UZ|Uzbekistan|41|64|Asia
VN|Vietnam,Vietnã|16|106|Asia
BH|Bahrain|26|50.5|Middle East
IR|Iran,Irán,Irã|32|53|Middle East
IQ|Iraq,Iraque|33|44|Middle East
IL|Israel|31.5|34.75|Middle East
JO|Jordan|31|36|Middle East
KW|Kuwait|29.5|45.75|Middle East
LB|Lebanon,Líbano|33.8|35.8|Middle East
OM|Oman|21|57|Middle East
PS|Palestine,Palestina|32|35.25|Middle East
QA|Qatar|25.5|51.25|Middle East
SA|Saudi Arabia|25|45|Middle East
SY|Syria,Siria,Síria|35|38|Middle East
TR|Türkiye,Turkey,Turquía,Turquia|39|35|Middle East
AE|United Arab Emirates,UAE|24|54|Middle East
YE|Yemen|15|48|Middle East
AL|Albania|41|20|Europe
AD|Andorra|42.5|1.5|Europe
AT|Austria,Áustria|47.3|13.3|Europe
BY|Belarus|53|28|Europe
BE|Belgium,Bélgica|50.8|4|Europe
BA|Bosnia and Herzegovina,Bosnia|44|18|Europe
BG|Bulgaria|43|25|Europe
HR|Croatia,Croacia,Croácia|45.2|15.5|Europe
CY|Cyprus|35|33|Europe
CZ|Czech Republic,Czechia|49.75|15.5|Europe
DK|Denmark,Dinamarca|56|10|Europe
EE|Estonia|59|26|Europe
FI|Finland,Finlandia,Finlândia|64|26|Europe
FR|France,Francia,França|46|2|Europe
GE|Georgia|42|43.5|Europe
DE|Germany,Alemania,Alemanha|51|9|Europe
GR|Greece,Grecia,Grécia|39|22|Europe
GL|Greenland,Groenlandia,Groenlândia|72|-40|Europe
HU|Hungary|47|20|Europe
IS|Iceland,Islandia,Islândia|65|-18|Europe
IE|Ireland,Irlanda|53|-8|Europe
IT|Italy,Italia,Itália|42.8|12.8|Europe
XK|Kosovo|42.6|21|Europe
LV|Latvia|57|25|Europe
LT|Lithuania|56|24|Europe
LU|Luxembourg|49.75|6.2|Europe
MT|Malta|35.9|14.4|Europe
MD|Moldova|47|29|Europe
MC|Monaco|43.7|7.4|Europe
ME|Montenegro|42.5|19.3|Europe
NL|Netherlands,Holanda,Países Bajos|52.5|5.75|Europe
MK|North Macedonia|41.8|22|Europe
NO|Norway,Noruega|62|10|Europe
PL|Poland,Polonia,Polônia|52|20|Europe
PT|Portugal|39.5|-8|Europe
RO|Romania|46|25|Europe
RU|Russia,Rusia,Rússia|60|100|Europe
RS|Serbia|44|21|Europe
SK|Slovakia|48.7|19.5|Europe
SI|Slovenia|46|15|Europe
ES|Spain,España,Espanha|40|-4|Europe
SE|Sweden,Suecia,Suécia|62|15|Europe
CH|Switzerland,Suiza,Suíça|47|8|Europe
UA|Ukraine,Ucrania,Ucrânia|49|32|Europe
GB|United Kingdom,UK,U.K.,Britain,Great Britain,Reino Unido|54|-2|Europe
AR|Argentina|-34|-64|Latin America
BZ|Belize,Belice|17.25|-88.75|Latin America
BO|Bolivia,Bolívia|-17|-65|Latin America
BR|Brazil,Brasil|-10|-55|Latin America
CL|Chile|-30|-71|Latin America
CO|Colombia,Colômbia|4|-72|Latin America
CR|Costa Rica|10|-84|Latin America
CU|Cuba|21.5|-80|Latin America
DO|Dominican Republic,República Dominicana|19|-70.7|Latin America
EC|Ecuador,Equador|-2|-77.5|Latin America
SV|El Salvador|13.8|-88.9|Latin America
GT|Guatemala|15.5|-90.25|Latin America
GY|Guyana|5|-59|Latin America
HT|Haiti,Haití|19|-72.4|Latin America
HN|Honduras|15|-86.5|Latin America
JM|Jamaica|18.25|-77.5|Latin America
MX|Mexico,México|23|-102|Latin America
NI|Nicaragua|13|-85|Latin America
PA|Panama,Panamá|9|-80|Latin America
PY|Paraguay,Paraguai|-23|-58|Latin America
PE|Peru,Perú|-10|-76|Latin America
PR|Puerto Rico|18.25|-66.5|Latin America
SR|Suriname|4|-56|Latin America
TT|Trinidad and Tobago|11|-61|Latin America
BS|Bahamas|24.25|-76|Latin America
BB|Barbados|13.2|-59.5|Latin America
UY|Uruguay,Uruguai|-33|-56|Latin America
VE|Venezuela|8|-66|Latin America
CA|Canada,Canadá|60|-95|North America
US|United States,U.S.,USA,US,America,Estados Unidos,EUA,EE.UU.,EE. UU.|38|-97|North America
AU|Australia,Austrália|-27|133|Oceania
FJ|Fiji|-18|175|Oceania
KI|Kiribati|1.4|173|Oceania
MH|Marshall Islands|9|168|Oceania
FM|Micronesia|6.9|158.2|Oceania
PF|French Polynesia|-17.65|-149.43|Oceania
NR|Nauru|-0.5|166.9|Oceania
NZ|New Zealand,Aotearoa,Nueva Zelanda,Nova Zelândia|-41|174|Oceania
PW|Palau|7.5|134.5|Oceania
PG|Papua New Guinea|-6|147|Oceania
WS|Samoa|-13.6|-172.3|Oceania
SB|Solomon Islands|-8|159|Oceania
TO|Tonga|-20|-175|Oceania
TV|Tuvalu|-8|178|Oceania
VU|Vanuatu|-16|167|Oceania`;

// Place line: names (first is the display name)|ISO2|lat|lon
const PLACES = `
Nairobi|KE|-1.29|36.82
Mombasa|KE|-4.04|39.67
Lagos|NG|6.52|3.38
Abuja|NG|9.06|7.49
Bauchi|NG|10.31|9.84
Niger State|NG|9.93|5.6
Kano|NG|12|8.52
Nasarawa|NG|8.5|8.2
Accra|GH|5.6|-0.19
Kigali|RW|-1.94|30.06
Kampala|UG|0.35|32.58
Addis Ababa|ET|9.03|38.74
Cape Town|ZA|-33.92|18.42
Johannesburg|ZA|-26.2|28.05
Durban|ZA|-29.86|31.03
Dakar|SN|14.72|-17.47
Cairo|EG|30.04|31.24
Dar es Salaam|TZ|-6.79|39.21
Serengeti|TZ|-2.33|34.83
Lusaka|ZM|-15.39|28.32
Harare|ZW|-17.83|31.05
Mumbai|IN|19.08|72.88
Delhi,New Delhi|IN|28.61|77.21
Bengaluru,Bangalore|IN|12.97|77.59
Chennai|IN|13.08|80.27
Kolkata|IN|22.57|88.36
Hyderabad|IN|17.39|78.49
Pune|IN|18.52|73.86
Jaipur|IN|26.91|75.79
Ahmedabad|IN|23.02|72.57
Kerala|IN|10.85|76.27
Tamil Nadu|IN|11.13|78.66
Karnataka|IN|15.32|75.71
Maharashtra|IN|19.75|75.71
Gujarat|IN|22.26|71.19
Rajasthan|IN|27.02|74.22
Odisha|IN|20.95|85.1
Assam|IN|26.2|92.94
Meghalaya|IN|25.47|91.37
Nagaland|IN|26.16|94.56
Manipur|IN|24.66|93.91
Mizoram|IN|23.16|92.94
Sikkim|IN|27.53|88.51
Arunachal Pradesh|IN|28.22|94.73
Bihar|IN|25.1|85.31
Jharkhand|IN|23.61|85.28
Uttar Pradesh|IN|26.85|80.95
Uttarakhand|IN|30.07|79.02
Kashmir,Kashmiri|IN|34.08|74.8
Himachal Pradesh,Himachal|IN|31.1|77.17
Madhya Pradesh|IN|22.97|78.66
Andhra Pradesh|IN|15.91|79.74
Telangana|IN|18.11|79.02
West Bengal|IN|22.99|87.86
Chhattisgarh|IN|21.28|81.87
Haryana|IN|29.06|76.09
Ladakh|IN|34.15|77.58
Goa|IN|15.3|74.12
Dhaka|BD|23.81|90.41
Kathmandu|NP|27.72|85.32
Colombo|LK|6.93|79.86
Tokyo|JP|35.68|139.69
Kyoto|JP|35.01|135.77
Osaka|JP|34.69|135.5
Seoul|KR|37.57|126.98
Beijing|CN|39.9|116.4
Shanghai|CN|31.23|121.47
Shenzhen|CN|22.54|114.06
Hong Kong|CN|22.32|114.17
Taipei|TW|25.03|121.57
Bangkok|TH|13.76|100.5
Hanoi|VN|21.03|105.85
Ho Chi Minh City|VN|10.82|106.63
Jakarta|ID|-6.21|106.85
Bali|ID|-8.34|115.09
Sumatra|ID|-0.59|101.34
Sulawesi|ID|-1.85|120.53
Manila|PH|14.6|120.98
Palawan|PH|9.83|118.74
Kuala Lumpur|MY|3.14|101.69
Sabah|MY|5.98|116.07
Istanbul|TR|41.01|28.98
Dubai|AE|25.2|55.27
Gaza|PS|31.5|34.47
London|GB|51.51|-0.13
England,Inglaterra|GB|52.36|-1.17
Scotland,Escócia,Escocia|GB|56.49|-4.2
Wales|GB|52.13|-3.78
Caithness,Dunnet Burn|GB|58.6|-3.35
Cambridge|GB|52.2|0.12
Northern Ireland|GB|54.79|-6.49
Manchester|GB|53.48|-2.24
Liverpool|GB|53.41|-2.98
Glasgow|GB|55.86|-4.25
Edinburgh|GB|55.95|-3.19
Bristol|GB|51.45|-2.59
Cornwall|GB|50.27|-5.05
Yorkshire|GB|53.96|-1.08
Dublin|IE|53.35|-6.26
Paris|FR|48.86|2.35
Marseille|FR|43.3|5.37
Berlin|DE|52.52|13.4
Hamburg|DE|53.55|9.99
Munich|DE|48.14|11.58
Amsterdam|NL|52.37|4.9
Rotterdam|NL|51.92|4.48
Utrecht|NL|52.09|5.12
Brussels|BE|50.85|4.35
Copenhagen|DK|55.68|12.57
Stockholm|SE|59.33|18.07
Oslo|NO|59.91|10.75
Helsinki|FI|60.17|24.94
Vienna|AT|48.21|16.37
Zurich|CH|47.38|8.54
Geneva|CH|46.2|6.14
Rome|IT|41.9|12.5
Milan|IT|45.46|9.19
Sicily|IT|37.6|14.02
Madrid|ES|40.42|-3.7
Barcelona|ES|41.39|2.17
Lisbon,Lisboa|PT|38.72|-9.14
Athens|GR|37.98|23.73
Prague,Praga|CZ|50.08|14.44
Warsaw|PL|52.23|21.01
Kyiv|UA|50.45|30.52
Mexico City,Ciudad de México|MX|19.43|-99.13
Oaxaca|MX|17.07|-96.73
Yucatán|MX|20.71|-89.09
Culiacán|MX|24.81|-107.39
Bogotá|CO|4.71|-74.07
Medellín|CO|6.25|-75.56
Quito|EC|-0.18|-78.47
Galápagos,Galapagos|EC|-0.83|-91.14
Buenos Aires|AR|-34.6|-58.38
São Paulo,SP|BR|-23.55|-46.63
Rio de Janeiro|BR|-22.91|-43.17
Brasília|BR|-15.79|-47.88
Belo Horizonte|BR|-19.92|-43.94
Minas Gerais|BR|-18.51|-44.56
Salvador|BR|-12.97|-38.5
Bahia|BR|-12.58|-41.7
Recife|BR|-8.05|-34.88
Pernambuco|BR|-8.81|-36.95
Fortaleza|BR|-3.73|-38.53
Ceará|BR|-5.5|-39.32
Curitiba|BR|-25.43|-49.27
Paraná|BR|-25.25|-52.02
Santa Catarina|BR|-27.24|-50.22
Rio Grande do Sul|BR|-30.03|-51.22
Porto Alegre|BR|-30.03|-51.22
Mato Grosso do Sul|BR|-20.77|-54.79
Mato Grosso|BR|-12.68|-56.92
Goiás|BR|-15.83|-49.84
Espírito Santo|BR|-19.18|-40.31
Manaus|BR|-3.12|-60.02
Pantanal|BR|-17.7|-57.4
Patagonia|AR|-41.8|-68.9
New York City,NYC|US|40.71|-74.01
New York|US|42.9|-75.5
Los Angeles|US|34.05|-118.24
San Francisco|US|37.77|-122.42
San Diego|US|32.72|-117.16
Chicago|US|41.88|-87.63
Boston|US|42.36|-71.06
Seattle|US|47.61|-122.33
Philadelphia|US|39.95|-75.17
Detroit|US|42.33|-83.05
Denver|US|39.74|-104.99
Atlanta|US|33.75|-84.39
Houston|US|29.76|-95.37
Dallas|US|32.78|-96.8
New Orleans|US|29.95|-90.07
Minneapolis|US|44.98|-93.27
Pittsburgh|US|40.44|-80
Alabama|US|32.8|-86.8
Alaska|US|64|-152
Arizona|US|34.3|-111.7
Arkansas|US|34.8|-92.4
California,Califórnia|US|37|-120
Colorado|US|39|-105.5
Connecticut|US|41.6|-72.7
Florida,Flórida|US|28.6|-82.4
Hawaii,Hawai‘i,Hawaiʻi,Havaí|US|20.3|-156.4
Idaho|US|44.4|-114.6
Illinois|US|40|-89.2
Indiana|US|39.9|-86.3
Iowa|US|42|-93.5
Kansas City|US|39.1|-94.58
Kansas|US|38.5|-98.4
Kentucky|US|37.5|-85.3
Louisiana|US|31|-92
Maine|US|45.4|-69.2
Maryland|US|39|-76.8
Massachusetts|US|42.3|-71.8
Michigan|US|44.3|-85.4
Minnesota|US|46.3|-94.3
Mississippi|US|32.7|-89.7
Missouri|US|38.4|-92.5
Montana|US|47|-109.6
Nebraska|US|41.5|-99.8
Nevada|US|39.3|-116.6
New Hampshire|US|43.7|-71.6
New Jersey|US|40.2|-74.7
New Mexico|US|34.4|-106.1
North Carolina|US|35.6|-79.4
North Dakota|US|47.5|-100.5
Ohio|US|40.3|-82.8
Oklahoma|US|35.6|-97.5
Oregon|US|43.9|-120.6
Portland|US|45.52|-122.68
Pennsylvania|US|40.9|-77.8
Rhode Island|US|41.7|-71.6
South Carolina|US|33.9|-80.9
South Dakota|US|44.4|-100.2
Tennessee|US|35.9|-86.4
Texas|US|31.5|-99.3
Utah|US|39.3|-111.7
Vermont|US|44.1|-72.7
Virginia|US|37.5|-78.9
West Virginia|US|38.6|-80.6
Wisconsin|US|44.6|-89.9
Wyoming|US|43|-107.6
Yellowstone|US|44.6|-110.5
Toronto|CA|43.65|-79.38
Vancouver|CA|49.28|-123.12
Montreal|CA|45.5|-73.57
British Columbia|CA|54|-125
Ontario|CA|50|-85
Quebec|CA|52|-72
Alberta|CA|55|-115
Nova Scotia|CA|45|-63
Sydney|AU|-33.87|151.21
Melbourne|AU|-37.81|144.96
Brisbane|AU|-27.47|153.03
Queensland|AU|-22.6|144.5
New South Wales|AU|-32|147
Tasmania|AU|-42|146.6
Auckland|NZ|-36.85|174.76
Otago|NZ|-45.48|169.93
Wellington|NZ|-41.29|174.78`;

// Phrases that contain a place name but do not say where the story happened.
export const IGNORE_PHRASES = ['New York Times', 'Washington Post', 'Los Angeles Times', 'Boston Globe', 'Chicago Tribune',
  'Paris Agreement', 'Paris Climate', 'Acuerdo de París', 'Kyoto Protocol', 'Gulf of Mexico', 'Golfo de México', 'Guinea pig', 'Guinea Pig',
  'Brazil nut', 'Bank of America', 'Latin America', 'South America', 'North America', 'Central America', 'Copenhagen Zoo', 'Voice of America',
  'Good Morning America', 'New England', 'East China Sea', 'South China Sea', 'British Columbia River', 'Mississippi River', 'Colorado River',
  'BBC Scotland', 'BBC Wales', 'Times of India', 'Better India', 'Air India', 'Bristol Myers', 'Captain America', 'Miss America',
  'Prince of Wales', 'Princess of Wales', 'New Scotland Yard', 'Florida State', 'Boston Marathon', 'Boston Dynamics', 'El Salvador del Mundo'];

// Also words, people's names or two places at once: need "in", "from", "across"... in front.
export const STRICT = new Set(['Georgia', 'Jordan', 'Chad', 'Turkey', 'Guinea', 'Virginia', 'Salvador', 'Wellington', 'Sydney', 'Florence',
  'Bristol', 'Lagos', 'America', 'US', 'Samoa', 'SP', 'Montana', 'Colombo', 'Indiana', 'Israel', 'Durban', 'Mali', 'Benin', 'Niger', 'Togo',
  'Paraná', 'Dallas', 'Houston', 'Denver']);
// Never resolvable from a bare name: Georgia is a country and a US state.
const AMBIGUOUS = new Set(['Georgia']);

const rows = (text) => text.trim().split('\n').map((l) => l.split('|'));
export const countries = new Map(rows(COUNTRIES).map(([code, names, lat, lon, region]) =>
  [code, { code, name: names.split(',')[0], names: names.split(','), lat: +lat, lon: +lon, region }]));

export const entries = [
  ...[...countries.values()].flatMap((c) => c.names.map((n) => ({ match: n, place: c.name, country: c.name, lat: c.lat, lon: c.lon, region: c.region, isCountry: true }))),
  ...rows(PLACES).flatMap(([names, code, lat, lon]) => names.split(',').map((n) => {
    const c = countries.get(code);
    return { match: n, place: names.split(',')[0], country: c.name, lat: +lat, lon: +lon, region: c.region, isCountry: false };
  })),
].filter((e) => !AMBIGUOUS.has(e.match)).sort((a, b) => b.match.length - a.match.length);

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const PREP = "(?:in|In|from|From|across|Across|near|Near|en|En|em|Em|no|na|No|Na|de|do|da|of|to|the)";
const compiled = entries.map((e) => ({ ...e, re: new RegExp(`${STRICT.has(e.match) ? `(?<=\\b${PREP}\\s)` : ''}(?<![\\p{L}\\p{N}-])${esc(e.match)}(?![\\p{L}\\p{N}]|-\\p{L})`, 'gu') }));

// "UK-based" and "Belgium-sized" are excluded by the regex above; travel plans are excluded here.
const TRAVEL = /\b(?:trip|flight|journey|viagem|viaje) (?:to|à|ao|a|para) (?:\p{Lu}[\p{L}]+ ?)+/gu;

function findAll(text) {
  let t = text.replace(TRAVEL, (m) => ' '.repeat(m.length));
  for (const p of IGNORE_PHRASES) t = t.replaceAll(p, ' '.repeat(p.length));
  const hits = [];
  for (const e of compiled) { // longest names first, blanked once used, so "New Mexico" never yields "Mexico"
    t = t.replace(e.re, (m, off) => { hits.push({ ...e, at: off }); return ' '.repeat(m.length); });
  }
  return hits.sort((a, b) => a.at - b.at);
}

// Nationalities never set a place, but one in the headline that disagrees with the excerpt's place cancels it.
const PEOPLE = {
  Australia: 'Australians?', India: 'Indians?', 'United Kingdom': 'British|English|Scottish|Welsh|Cornish', 'United States': 'Americans?', Canada: 'Canadians?', Brazil: 'Brazilian|Brasileir[oa]s?', Mexico: 'Mexicans?', Argentina: 'Argentine|Argentinian',
  Peru: 'Peruvian', Colombia: 'Colombian', Chile: 'Chilean', Kenya: 'Kenyans?', Nigeria: 'Nigerians?', Ghana: 'Ghanaian', 'South Africa': 'South Africans?', Uganda: 'Ugandan', Ethiopia: 'Ethiopian', Tanzania: 'Tanzanian|Maasai', Indonesia: 'Indonesian',
  Japan: 'Japanese', China: 'Chinese', Vietnam: 'Vietnamese', Thailand: 'Thai', Philippines: 'Filipin[oa]s?|Philippine', Nepal: 'Nepali|Nepalese', 'Sri Lanka': 'Sri Lankan', Germany: 'German', France: 'French', Spain: 'Spanish', Italy: 'Italian', Portugal: 'Portuguese',
  Sweden: 'Swedish', Norway: 'Norwegian', Denmark: 'Danish', Netherlands: 'Dutch', Switzerland: 'Swiss', Ireland: 'Irish', 'New Zealand': 'Kiwi', Palestine: 'Palestinian', Israel: 'Israeli', Ukraine: 'Ukrainian',
};
const peopleRe = Object.entries(PEOPLE).map(([country, re]) => [country, new RegExp(`(?<!\\p{L})(?:${re})(?!\\p{L})`, 'u')]);
// Continents and wide areas, in the languages of the feeds.
const AREAS = {
  Africa: "African?s?|África|african[oa]s?|Sahel|Serengeti|Congo Basin|Mount Elgon",
  Asia: "Asian?s?|Ásia|asiátic[oa]s?|Himalayas?|Himalayan|Mekong|Middle East",
  Europe: "Europe(?:ans?)?|Europa|europe[iu]?[ao]s?|Apennines?|Alps|Balkans?|Carpathians?|Mediterranean|Scandinavian?|Nordic|EU",
  'Latin America': "(?:Latin|South|Central) America(?:ns?)?|América Latina|Latinoamérica|Caribbean|Caribe|Amazon(?! (?:[Dd]river|[Dd]elivery|[Ww]orker|Prime|[Ee]mployee|[Pp]ackage|[Ww]arehouse))|Amazonian|Amazônia|Amazonía|Andes|Andean|Orinoco|Patagonian?|Mayan",
  'North America': "North America(?:ns?)?|New Yorkers|Appalachian?s?|Rocky Mountains|Great Lakes|Yellowstone|New England",
  Oceania: "[Kk]oalas?|[Cc]oalas?|Oceania|Pacific Islands?|Outback|Great Barrier Reef|Aboriginal|Māori|Maori",
};
const areaRe = Object.entries(AREAS).map(([region, re]) => [region, new RegExp(`(?<![\\p{L}\\p{N}-])(?:${re})(?!\\p{L})`, 'u')]);
const ELSEWHERE = /\babroad\b|no exterior|en el extranjero/iu;

const only = (list) => { const set = new Set(list.filter(Boolean)); return set.size === 1 ? [...set][0] : null; };
const peopleIn = (text) => peopleRe.filter(([, re]) => re.test(text)).map(([c]) => byName.get(c));

function placeIn(text) {
  const hits = findAll(text);
  if (!hits.length || new Set(hits.map((h) => h.country)).size > 1) return { hits, place: null };
  const local = [...new Map(hits.filter((h) => !h.isCountry).map((h) => [h.place, h])).values()];
  const { place, country, lat, lon, region } = local.length === 1 ? local[0] : { ...hits[0], ...countryOf(hits[0].country) };
  return { hits, place: { place, country, lat, lon, region } };
}
const regionOnly = (region) => (region ? { region, place: null, country: null, lat: null, lon: null } : null);

/**
 * Where a story happened. The headline always wins: a place, then a continent or area, then a nationality.
 * Only when it names none of these is the summary read, sentence by sentence. Two countries in the same text mean
 * the place is not known, but if both are in one region, the region is. Returns null when nothing is found.
 */
// "Gives up a trip to Spain", "turned down a Swiss job": named, but nothing happened there.
const NOT_THERE = /\b(?:trips? to|flights? to|turn(?:s|ed)? down (?:an? )?|viagem (?:à|ao|para|pra|pro)(?: [ao])?|viaje a)\s*\p{Lu}\p{L}+/gu;

export function detectPlace(rawTitle, rawSummary = '') {
  const [title, summary] = [rawTitle, rawSummary].map((t) => t.replace(NOT_THERE, ' '));
  const read = (text) => {
    const { hits, place } = placeIn(text);
    const areas = areaRe.filter(([, re]) => re.test(text)).map(([r]) => r);
    if (place) return place;
    if (hits.length) return regionOnly(only(hits.map((h) => h.region))) ?? { region: null };
    return regionOnly(only(areas)) ?? regionOnly(only(peopleIn(text).map((c) => c?.region)));
  };
  const fromTitle = read(title);
  const known = fromTitle?.region ? fromTitle : null;
  // The headline says where, but not exactly: the summary may name the place, if it agrees.
  for (const s of sentences(summary)) {
    if (ELSEWHERE.test(s)) break;
    const found = read(s);
    if (!found?.region) continue;
    if (!known) return found;
    if (known.place) return known;
    const people = peopleIn(title);
    const agrees = people.length ? people.some((c) => c?.name === found.country) : found.region === known.region;
    if (found.place && agrees) return found;
  }
  return known;
}
const byName = new Map([...countries.values()].map((c) => [c.name, c]));
const countryOf = (name) => { const c = byName.get(name); return { place: c.name, lat: c.lat, lon: c.lon }; };
