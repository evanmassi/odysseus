export interface KnownClone {
  clone: string;
  target: string;
  host: string;
  isotype: string;
  reactivity: string;
}

const clones = (list: string, reactivity: string): KnownClone[] =>
  list
    .trim()
    .split('\n')
    .map(line => {
      const [clone, target, host, isotype] = line.split(';').map(part => part.trim());
      return { clone, target, host, isotype, reactivity };
    });

const HUMAN_CLONES = `
OKT3; CD3; Mouse; IgG2a, κ
UCHT1; CD3; Mouse; IgG1, κ
SK7; CD3; Mouse; IgG1, κ
HIT3a; CD3; Mouse; IgG2a, κ
RPA-T4; CD4; Mouse; IgG1, κ
SK3; CD4; Mouse; IgG1, κ
OKT4; CD4; Mouse; IgG2b, κ
RPA-T8; CD8; Mouse; IgG1, κ
SK1; CD8; Mouse; IgG1, κ
HIT8a; CD8; Mouse; IgG1, κ
HIB19; CD19; Mouse; IgG1, κ
SJ25C1; CD19; Mouse; IgG1, κ
SJ25-C1; CD19; Mouse; IgG1, κ
2H7; CD20; Mouse; IgG2b, κ
M5E2; CD14; Mouse; IgG2a, κ
63D3; CD14; Mouse; IgG1, κ
3G8; CD16; Mouse; IgG1, κ
HCD56; CD56; Mouse; IgG1, κ
5.1H11; CD56; Mouse; IgG1, κ
HI30; CD45; Mouse; IgG1, κ
2D1; CD45; Mouse; IgG1, κ
HI100; CD45RA; Mouse; IgG2b, κ
UCHL1; CD45RO; Mouse; IgG2a, κ
L243; HLA-DR; Mouse; IgG2a, κ
G46-6; HLA-DR; Mouse; IgG2a, κ
G043H7; CCR7; Mouse; IgG2a, κ
O323; CD27; Mouse; IgG1, κ
CD28.2; CD28; Mouse; IgG1, κ
BC96; CD25; Mouse; IgG1, κ
M-A251; CD25; Mouse; IgG1, κ
A019D5; CD127; Mouse; IgG1, κ
FN50; CD69; Mouse; IgG1, κ
HIT2; CD38; Mouse; IgG1, κ
EH12.2H7; PD-1; Mouse; IgG1, κ
6H6; CD123; Mouse; IgG1, κ
ICRF44; CD11b; Mouse; IgG1, κ
B-ly6; CD11c; Mouse; IgG1, κ
WM53; CD33; Mouse; IgG1, κ
WM-53; CD33; Mouse; IgG1, κ
104D2; CD117 (c-Kit); Mouse; IgG1, κ
8G12; CD34; Mouse; IgG1, κ
236A/E7; FoxP3; Mouse; IgG1, κ
PCH101; FoxP3; Rat; IgG2a, κ
259D; FoxP3; Mouse; IgG1, κ
4S.B3; IFN-γ; Mouse; IgG1, κ
MAb11; TNF-α; Mouse; IgG1, κ
MQ1-17H12; IL-2; Rat; IgG2a, κ
BL168; IL-17A; Mouse; IgG1, κ
GB11; Granzyme B; Mouse; IgG1, κ
dG9; Perforin; Mouse; IgG2b, κ
B56; Ki-67; Mouse; IgG1, κ
`;

const MOUSE_CLONES = `
145-2C11; CD3ε; Armenian hamster; IgG1, κ
17A2; CD3; Rat; IgG2b, κ
GK1.5; CD4; Rat; IgG2b, κ
RM4-5; CD4; Rat; IgG2a, κ
RM4.5; CD4; Rat; IgG2a, κ
53-6.7; CD8a; Rat; IgG2a, κ
6D5; CD19; Rat; IgG2a, κ
1D3; CD19; Rat; IgG2a, κ
RA3-6B2; CD45R/B220; Rat; IgG2a, κ
30-F11; CD45; Rat; IgG2b, κ
M1/70; CD11b; Rat; IgG2b, κ
N418; CD11c; Armenian hamster; IgG2
BM8; F4/80; Rat; IgG2a, κ
1A8; Ly6G; Rat; IgG2a, κ
HK1.4; Ly6C; Rat; IgG2c, κ
RB6-8C5; Ly6G/Ly6C (Gr-1); Rat; IgG2b, κ
PK136; NK1.1; Mouse; IgG2a, κ
DX5; CD49b; Rat; IgM, κ
M5/114.15.2; I-A/I-E; Rat; IgG2b, κ
M5/114; I-A/I-E; Rat; IgG2b, κ
H57-597; TCRβ; Armenian hamster; IgG2, λ1
GL3; TCRγδ; Armenian hamster; IgG2, κ
TER-119; TER-119; Rat; IgG2b, κ
2B8; CD117 (c-Kit); Rat; IgG2b, κ
ACK2; CD117 (c-Kit); Rat; IgG2b, κ
30-H12; CD90.2; Rat; IgG2b, κ
53-2.1; CD90.2; Rat; IgG2a, κ
E13-161.7; Ly6A/E (Sca-1); Rat; IgG2a, κ
A7R34; CD127; Rat; IgG2a, κ
281-2; CD138; Rat; IgG2a, κ
IM7; CD44; Rat; IgG2b, κ
MEL-14; CD62L; Rat; IgG2a, κ
PC61; CD25; Rat; IgG1, λ
7D4; CD25; Rat; IgM, κ
FJK-16s; FoxP3; Rat; IgG2a, κ
MF-14; FoxP3; Rat; IgG2b, κ
H1.2F3; CD69; Armenian hamster; IgG1, λ3
29F.1A12; PD-1; Rat; IgG2a, κ
RMP1-30; PD-1; Rat; IgG2b, κ
J43; PD-1; Armenian hamster; IgG2, κ
2.4G2; CD16/CD32; Rat; IgG2b, κ
XMG1.2; IFN-γ; Rat; IgG1, κ
MP6-XT22; TNF-α; Rat; IgG1, κ
TC11-18H10.1; IL-17A; Rat; IgG1, κ
TC11-18H10; IL-17A; Rat; IgG1, κ
11B11; IL-4; Rat; IgG1, κ
SolA15; Ki-67; Rat; IgG2a, κ
2F1; KLRG1; Syrian hamster; IgG2, κ
37.51; CD28; Syrian hamster; IgG2, λ1
FGK45; CD40; Rat; IgG2a, κ
FGK4.5; CD40; Rat; IgG2a, κ
UC10-4B9; CTLA-4; Armenian hamster; IgG
9H10; CTLA-4; Syrian hamster; IgG
2E7; CD103; Armenian hamster; IgG
GL-1; CD86; Rat; IgG2a, κ
GL1; CD86; Rat; IgG2a, κ
16-10A1; CD80; Armenian hamster; IgG2, κ
E50-2440; Siglec-F; Rat; IgG2a, κ
`;

const HUMAN_AND_MOUSE_CLONES = `
22F6; Helios; Armenian hamster; IgG
`;

const SPECIES_SEPARATOR = ', ';

export const KNOWN_CLONES: readonly KnownClone[] = [
  ...clones(HUMAN_CLONES, 'Human'),
  ...clones(MOUSE_CLONES, 'Mouse'),
  ...clones(HUMAN_AND_MOUSE_CLONES, ['Human', 'Mouse'].join(SPECIES_SEPARATOR)),
];

export const reactsWith = (known: KnownClone, species: string): boolean =>
  known.reactivity.split(SPECIES_SEPARATOR).includes(species);

const escapeForPattern = (text: string) => text.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');

const CLONE_PATTERN = new RegExp(
  `(?<![\\w./-])(${[...KNOWN_CLONES]
    .map(known => known.clone)
    .sort((a, b) => b.length - a.length)
    .map(escapeForPattern)
    .join('|')})(?![\\w./-])`,
  'i'
);

const CLONE_BY_SPELLING = new Map(KNOWN_CLONES.map(known => [known.clone.toLowerCase(), known]));

export function knownCloneIn(text: string): KnownClone | undefined {
  const found = text.match(CLONE_PATTERN)?.[1];
  return found ? CLONE_BY_SPELLING.get(found.toLowerCase()) : undefined;
}
