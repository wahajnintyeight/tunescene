export type Country = { ID: string; Name: string; Also: string[] };
// Code, name, then other spellings. Country used to be free text, so Discover
// also asks for people who wrote one of these.
const list = `AF Afghanistan|AL Albania|DZ Algeria|AS American Samoa|AD Andorra|AO Angola|AI Anguilla|AG Antigua and Barbuda|AR Argentina|AM Armenia|AW Aruba|AU Australia|AT Austria|AZ Azerbaijan|BS Bahamas|BH Bahrain|BD Bangladesh|BB Barbados|BY Belarus|BE Belgium|BZ Belize|BJ Benin|BM Bermuda|BT Bhutan|BO Bolivia|BA Bosnia and Herzegovina=Bosnia|BW Botswana|BR Brazil=Brasil|VG British Virgin Islands|BN Brunei|BG Bulgaria|BF Burkina Faso|BI Burundi|KH Cambodia|CM Cameroon|CA Canada|CV Cape Verde=Cabo Verde|KY Cayman Islands|CF Central African Republic|TD Chad|CL Chile|CN China|CO Colombia|KM Comoros|CG Congo=Republic of the Congo|CD Congo (DRC)=DRC=DR Congo=Democratic Republic of the Congo|CK Cook Islands|CR Costa Rica|CI Côte d’Ivoire=Ivory Coast=Cote d'Ivoire|HR Croatia|CU Cuba|CW Curaçao=Curacao|CY Cyprus|CZ Czechia=Czech Republic|DK Denmark|DJ Djibouti|DM Dominica|DO Dominican Republic|EC Ecuador|EG Egypt|SV El Salvador|GQ Equatorial Guinea|ER Eritrea|EE Estonia|SZ Eswatini=Swaziland|ET Ethiopia|FK Falkland Islands|FO Faroe Islands|FJ Fiji|FI Finland|FR France|GF French Guiana|PF French Polynesia|GA Gabon|GM Gambia|GE Georgia|DE Germany=Deutschland|GH Ghana|GI Gibraltar|GR Greece|GL Greenland|GD Grenada|GP Guadeloupe|GU Guam|GT Guatemala|GG Guernsey|GN Guinea|GW Guinea-Bissau|GY Guyana|HT Haiti|HN Honduras|HK Hong Kong|HU Hungary|IS Iceland|IN India|ID Indonesia|IR Iran|IQ Iraq|IE Ireland|IM Isle of Man|IL Israel|IT Italy=Italia|JM Jamaica|JP Japan|JE Jersey|JO Jordan|KZ Kazakhstan|KE Kenya|KI Kiribati|XK Kosovo|KW Kuwait|KG Kyrgyzstan|LA Laos|LV Latvia|LB Lebanon|LS Lesotho|LR Liberia|LY Libya|LI Liechtenstein|LT Lithuania|LU Luxembourg|MO Macao=Macau|MG Madagascar|MW Malawi|MY Malaysia|MV Maldives|ML Mali|MT Malta|MH Marshall Islands|MQ Martinique|MR Mauritania|MU Mauritius|YT Mayotte|MX Mexico=México|FM Micronesia|MD Moldova|MC Monaco|MN Mongolia|ME Montenegro|MS Montserrat|MA Morocco|MZ Mozambique|MM Myanmar=Burma|NA Namibia|NR Nauru|NP Nepal|NL Netherlands=Holland=The Netherlands|NC New Caledonia|NZ New Zealand|NI Nicaragua|NE Niger|NG Nigeria|NU Niue|KP North Korea|MK North Macedonia=Macedonia|MP Northern Mariana Islands|NO Norway|OM Oman|PK Pakistan|PW Palau|PS Palestine|PA Panama|PG Papua New Guinea|PY Paraguay|PE Peru|PH Philippines=The Philippines|PL Poland|PT Portugal|PR Puerto Rico|QA Qatar|RE Réunion=Reunion|RO Romania|RU Russia=Russian Federation|RW Rwanda|WS Samoa|SM San Marino|ST São Tomé and Príncipe=Sao Tome and Principe|SA Saudi Arabia=KSA|SN Senegal|RS Serbia|SC Seychelles|SL Sierra Leone|SG Singapore|SX Sint Maarten|SK Slovakia|SI Slovenia|SB Solomon Islands|SO Somalia|ZA South Africa|KR South Korea=Korea=Republic of Korea|SS South Sudan|ES Spain=España|LK Sri Lanka|BL St Barthélemy=Saint Barthélemy|SH St Helena=Saint Helena|KN St Kitts and Nevis=Saint Kitts and Nevis|LC St Lucia=Saint Lucia|MF St Martin=Saint Martin|PM St Pierre and Miquelon=Saint Pierre and Miquelon|VC St Vincent and the Grenadines=Saint Vincent and the Grenadines|SD Sudan|SR Suriname|SE Sweden|CH Switzerland|SY Syria|TW Taiwan|TJ Tajikistan|TZ Tanzania|TH Thailand|TL Timor-Leste=East Timor|TG Togo|TK Tokelau|TO Tonga|TT Trinidad and Tobago=Trinidad|TN Tunisia|TR Türkiye=Turkey=Turkiye|TM Turkmenistan|TC Turks and Caicos Islands|TV Tuvalu|UG Uganda|UA Ukraine|AE United Arab Emirates=UAE|GB United Kingdom=UK=Great Britain=Britain=England=Scotland=Wales=Northern Ireland|US United States=USA=US=United States of America=America|VI US Virgin Islands|UY Uruguay|UZ Uzbekistan|VU Vanuatu|VA Vatican City|VE Venezuela|VN Vietnam=Viet Nam|WF Wallis and Futuna|YE Yemen|ZM Zambia|ZW Zimbabwe`;
const plain = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[’'.]/g, "")
    .toLowerCase()
    .trim();
export const countries: Country[] = list
  .split("|")
  .map((line) => {
    const [Name, ...Also] = line.slice(3).split("=");
    return { ID: line.slice(0, 2), Name, Also };
  })
  .sort((a, b) => (plain(a.Name) < plain(b.Name) ? -1 : 1));
export const flag = (code: string) =>
  String.fromCodePoint(...[...code].map((x) => 0x1f1e6 + x.charCodeAt(0) - 65));
// The country a member meant by what they typed, if it is one.
export const countryNamed = (text: string) =>
  countries.find((c) =>
    [c.Name, ...c.Also].some((x) => plain(x) === plain(text)),
  );
// Countries with a word starting with the text. Names that start with it lead.
export function searchCountries(text: string) {
  const q = plain(text);
  if (!q) return countries;
  const rank = (c: Country) => {
    const names = [c.Name, ...c.Also].map(plain);
    if (names.includes(q)) return 0;
    if (names[0].startsWith(q)) return 1;
    if (names.some((x) => x.startsWith(q))) return 2;
    return names.some((x) => x.split(/[\s(-]+/).some((w) => w.startsWith(q)))
      ? 3
      : 4;
  };
  return countries
    .map((c) => ({ c, at: rank(c) }))
    .filter((x) => x.at < 4)
    .sort((a, b) => a.at - b.at)
    .map((x) => x.c);
}
// Discover for one country under any spelling, or for everywhere without one.
export const discoverPath = (name = "") =>
  "/people?" +
  [name, ...(countryNamed(name)?.Also ?? [])]
    .map((x) => "country=" + encodeURIComponent(x))
    .join("&");
