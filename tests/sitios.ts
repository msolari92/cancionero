/**
 * Canciones INVENTADAS con la forma exacta de lo que se copia con "Seleccionar todo" en cada sitio.
 * "^" es el carácter invisible con el que Cifra Club empieza cada renglón verdadero.
 */
const conInvisibles = (t: string) => t.replace(/^\^/gm, '\u200b');

const PIE_CIFRA = `
Composición: Nadie Conocido

¿Esta información es incorrecta?

Revisar composición

Envío por


Todos los artistas
Canciones
Herramientas
Comunidad
Suscripciones
Sobre el sitio web
Descarga la app
Idioma
Apariencia
Sigue a Cifra Club
Más música en
Hecho con
en todo Brasil

© 1996 - 2026, el mayor sitio web de educación musical de Latinoamérica
`;

const CABEZA_CIFRA = `Ir al contenido

Patio de tiza
Trío Ficticio




Tono: A
`;

/** En la PC los renglones vienen enteros. */
export const CIFRA_PC = conInvisibles(`${CABEZA_CIFRA}
^[Intro] A
^        Bm  E/B ( F#m  F5+  A/E )
^        D#m7(5-) ( E4(7/9)  D#m7(5-)  A )

^[Primera Parte]

^ A             E/B      F#m
^Tiza blanca sobre el patio largo
^ D               D#° A/E    F#4  F#
^nadie borra nunca lo que dije ayer
^E/B            A  ( A  Bm  A/C# )
^ni lo que escribo

^[Pre-Estribillo]

^ Bm7         E4(7/9)
^que la lluvia espere

^[Estribillo]

^ D             A7M
^Quedate un rato vecina
^ E4(7/9)       A
^que la noche no termina
${PIE_CIFRA}`);

/** En el celular, los renglones largos vienen partidos y las mitades intercaladas. */
export const CIFRA_CELULAR = conInvisibles(`${CABEZA_CIFRA}
^[Intro] A
^        Bm  E/B ( F#m  F5+  A/E )
^        D#m7(5-) ( E4(7/9)  
D#m7(5-)  A )

^[Primera Parte]

^ A             E/B      F#m
^Tiza blanca sobre el patio 
largo
^ D               D#° A/E    
^nadie borra nunca lo que dije 
F#4  F#
ayer
^E/B            A  ( A  Bm  
^ni lo que escribo
A/C# )

^[Pre-Estribillo]

^ Bm7         E4(7/9)
^que la lluvia espere

^[Estribillo]

^ D             A7M
^Quedate un rato vecina
^ E4(7/9)       A
^que la noche no termina
${PIE_CIFRA}`);

const LETRA_UG = `[Verse 1]
G
Tiza blanca sobre el patio
D7           G
nadie borra lo que escribo
 
 
[Pre-Chorus]
D7                  G
que la lluvia espere afuera
 
[Chorus]
          D7        G
Quedate un rato mas vecina
D7                  G
que la noche no termina`;

/** Los dos acordes sueltos de arriba son los dibujos de la página, no la canción. */
export const ULTIMATE_CELULAR = `
Patio De Tiza Chords by Trio Ficticio
214 views, added to favorites 14 times
About this tab version: This is an invented song. Play it slowly, with the capo if you need it.
Difficulty: Beginner
Tuning: E A D G B E
Key: G
Capo: 2nd fret
Author: Nadie
Last edit: Dec 22, 2020
CHORDS
G
D7
AUTOSCROLL
LISTEN
PDF
${LETRA_UG}
X
Please rate this tab
0
VERSIONS
Ver 1
COMMENTS

X
All artists
# A B C D E F G H I J K L M N O P Q R S T U V W X Y Z
ULTIMATE
GUITAR
COM
© 2026
Ultimate-Guitar.com
All rights reserved
`;

export const ULTIMATE_PC = `
Tabs
Courses
Songbooks
Articles
Pro+
Search


Patio De Tiza Chords by Trio Ficticio
214 views14 saves
Author: Nadie [a] 82Difficulty: Beginner
This is an invented song. Play it slowly, with the capo if you need it.
Speed: 0.2
Transpose
Tuning: E A D G B EKey: GCapo: 2nd fret
${LETRA_UG}
X
More Versions
Ver 1 *
0.0
(0)

All artists
#
A
B
C
D
E
F
G
H
discover
About UG
© 2026
Ultimate-Guitar.com
All rights reserved
`;
