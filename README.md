# glyphcharts

Charts drawn in text. <!-- count -->40<!-- /count --> kinds, for the browser and the terminal, with no dependencies.

<!-- hero -->

```text
What works as bait, actual size

                         ____
                  _)xQ@####** **QQQo+__
               )J%%##****+++* ****#####*oL_
            _J%%#**++====---- ++++**#%%%##*U;.
           J%QOQ*==-:::.:;... ::--=++*#@@@##*+|.
         \@%%#*U-:......'.... ....::T++*%@@%#*+|.           Shrimp 41%
        \%%%#*+-::....              .'TO*%%@%#*+-.
        @%%#*+-:...                    `T#%%%%*+-.          Bread 26%
       J%%%#*+=...                       T%%%#*+-:.
       J%%@%#*=:.                        J%%%#++-..         Squid 17%
       J#%@@%#*X|.                      _@%%#*+=:..
        Q#%@Y|xQU|,                   _J%%#*++-:..          Luck 11%
        '+Z\@@@%#**U,,              .U%##*++=-:...
         `:+*#%@@%%#**Qo+_______xJQ#Q+=++==-:....           Cheese 5%
           `T+**##%%%%##******####***+==-:.....
            .'T=++++**********++++==--:-=....
               ..T--=========-----::...:".
                  .....::::::..........
                         ........
```

<!-- /hero -->

Every chart is a function that takes data and a size and gives back a grid of characters. Print it, color it, or put it in a page. It is text all the way, so you can select it, copy it, paste it in a commit message and read it over a bad connection.

- Real layout. Ticks land on round numbers, labels never touch, and every chart works from 24 columns to 200.
- Four sets of characters. Braille for fine lines, blocks for bars, box lines for diagrams, or only what is on a keyboard.
- Shades. Each cell knows how strong it is and what it is for, so one chart looks right as white on black and black on white.
- Cells know their data. Ask the grid what is under a cell and it tells you.

## Install

```sh
npm install glyphcharts
```

Or don't install it at all:

<!-- first -->

```text
$ npx glyphcharts bar 3 5 8

1 █████████████████████ 3

2 ███████████████████████████████████ 5

3 ████████████████████████████████████████████████████████ 8
```

<!-- /first -->

## In code

```js
import { line, toAnsi, toString } from "glyphcharts";

const grid = line({ labels: ["Mon", "Tue", "Wed"], series: [{ name: "Rain", values: [3, 5, 8] }] }, { width: 60, height: 12, title: "Rain", unit: "mm" });

console.log(toString(grid)); // plain text
console.log(toAnsi(grid)); // dim, normal and bold
console.log(toAnsi(grid, { theme: "phosphor" })); // or color
```

Data can be as plain as you like. These all work:

```js
bar([3, 5, 8]);
bar({ Mon: 3, Tue: 5, Wed: 8 });
bar([{ label: "Mon", value: 3 }, { label: "Tue", value: 5 }]);
bar({ Cats: [3, 5, 8], Dogs: [1, 1, 2] });
```

### Options every chart takes

| Option      | What it does                                                        |
| ----------- | ------------------------------------------------------------------- |
| `width`     | Columns                                                             |
| `height`    | Rows, title included. Leave it out and the chart picks what it needs |
| `charset`   | `auto`, `braille`, `block`, `box` or `ascii`                        |
| `title`     | Bold, on top                                                        |
| `note`      | Small, opposite the title                                           |
| `caption`   | One quiet line at the bottom                                        |
| `unit`      | Written after values                                                |
| `format`    | `(value) => string`, if you want to write values yourself           |
| `highlight` | The id of a datum to point out                                      |
| `into`      | A grid of the same size to draw in again, for animation             |

Most charts take a few more. Your editor knows them all, with a line about each.

### Pointing at things

```js
const grid = column({ Mon: 3, Tue: 5, Wed: 8 }, { width: 40 });
const datum = grid.hit(12, 6); // the cell under a pointer, in columns and rows

datum?.text; // "Tue 5"
column(data, { width: 40, highlight: datum?.id }); // drawn again with Tue lit
```

`describe(grid)` puts a whole chart in words, for a label or a screen reader.

### Composing a page

A grid can hold other grids:

```js
import { Grid, moon, line, toString } from "glyphcharts";

const page = new Grid(100, 20);
page.place(line(tides, { width: 70, height: 20 }), 0, 0);
page.place(moon(0.36, { width: 26, height: 13 }), 74, 3);
console.log(toString(page));
```

## In a page

```js
import { toHtml } from "glyphcharts";
import "glyphcharts/font.css";
import "glyphcharts/style.css";

element.innerHTML = toHtml(grid);
```

`style.css` turns shades into mixes of the text color, so a chart follows whatever it sits in. `--g0` to `--g4` and `--lit` change them. The markup is one `<pre>` with a few spans, and everything from your data is escaped.

`font.css` is optional: 21 KB for two weights of a face cut down from JetBrains Mono, with the lines, blocks and braille redrawn so they meet at the edges of the cell. With another font, set `line-height` to twice the width of a character.

### React

```jsx
import { column } from "glyphcharts";
import { Chart } from "glyphcharts/react";

<Chart chart={column} data={{ Mon: 3, Tue: 5, Wed: 8 }} options={{ title: "Rain", height: 12 }} onPoint={(datum) => console.log(datum?.text)} />;
```

It measures its box and draws the chart again when the width changes. Point at it, or tab to it and use the arrow keys. It renders on the server at `columns` wide.

## In a terminal

<!-- pipe -->

```text
$ cat rain.csv | npx glyphcharts column --title Rain --height 12

Rain

                                         286
                                        ▅▅▅▅  241
                                        ████ ▄▄▄▄
                     168            179 ████ ████
                    ▆▆▆▆  142  131 ████ ████ ████
                74  ████ ████ ▆▆▆▆ ████ ████ ████  77
           31  ▃▃▃▃ ████ ████ ████ ████ ████ ████ ▃▃▃▃  24
 18   12  ▂▂▂▂ ████ ████ ████ ████ ████ ████ ████ ████ ▁▁▁▁
▀▀▀▀─━━━━─▀▀▀▀─▀▀▀▀─▀▀▀▀─▀▀▀▀─▀▀▀▀─▀▀▀▀─▀▀▀▀─▀▀▀▀─▀▀▀▀─▀▀▀▀─
 Jan  Feb  Mar  Apr  May  Jun  Jul  Aug  Sep  Oct  Nov  Dec
```

<!-- /pipe -->

```sh
glyphcharts --all                      # one of everything
glyphcharts line                       # an example, and the data it takes
glyphcharts bar 3 5 8 --ascii          # only the characters on a keyboard
glyphcharts bar 3 5 8 --theme amber    # mono, night, paper, phosphor, amber or print
glyphcharts torus --spin               # dinner
echo "a -> b" | glyphcharts            # it can tell what most data is
```

It reads JSON, CSV, TSV or plain columns, and fits the window. Numbers can look the way people write them: `$1,204`, `41%`.

### Live

`--watch` keeps drawing as lines come in. A line is a number, or a few with names:

```sh
ping example.com | awk -F'time=' '/time=/ { print $2 + 0; fflush() }' | glyphcharts line --watch
while :; do echo "load=$(uptime | awk '{ print $(NF-2) }' | tr -d ,)"; sleep 1; done | glyphcharts line --watch
```

### Terminal notes

- Colors go away in a pipe, with `NO_COLOR` or with `--no-color`. `--color` or `FORCE_COLOR` brings them back.
- The default theme uses only dim, normal and bold, so it follows your own colors.
- If the locale says it isn't UTF-8, charts come out in ASCII.
- Gaps between the rows of a solid bar come from the terminal's line spacing. Set it to 1, or use `--charset braille` or `--ascii`.
- The last column stays empty, because some terminals wrap when it is used.

## Charsets

| Name      | Lines              | Bars     | Pictures                                  |
| --------- | ------------------ | -------- | ----------------------------------------- |
| `auto`    | braille            | blocks   | ASCII, each character picked for its shape |
| `braille` | braille            | braille  | braille                                   |
| `block`   | quarter blocks     | blocks   | shades                                    |
| `box`     | rounded box lines  | box lines | hatching, like an engraving               |
| `ascii`   | `- . ' " _ / \`    | `#`      | ASCII                                     |

The examples below use `auto` where GitHub's font has the characters and `ascii` where it doesn't.

## Every chart

<!-- gallery -->

### line

A value over time. `glyphcharts line 3 5 4 8 7 12`

```text
Hours of light

   |
18 + . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
   |                      x x x x x
16 + . . . . . . . . . .x. . . . . .x.x. . . . . . . . . . . .
   |                  x                 x
14 + . . . . . . . .x. . . . . . . . . . .x. . . . . . . . . .
   |              x  ____-----------____    x
12 + . .____------""". . . . . . . . . ."""""------_____ . . .
   | """    x                                   x       """""  Here
10 + . . .x. . . . . . . . . . . . . . . . . . . .x.x. . . . .
   |    x                                             x
 8 + .x. . . . . . . . . . . . . . . . . . . . . . . . .x.x. .
   +-+----+----+----+----+----+----+----+----+----+----+----x- Up north
    Jan  Feb  Mar  Apr  May  Jun  Jul  Aug  Sep  Oct  Nov  Dec
```

### area

A line with its ground filled. `glyphcharts area 3 5 4 8 7 12`

```text
Tide at the pier

3 + . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
  |          .-""""--
  |        .'::::::::'-                           .----_
2 + . . ..'::::::::::::'. . . . . . . . . . . ..-'::::::'-. . . . . . .
  |     - :::::::::::::::-                   .- :::::::::::-.
  |   -'::::::::::::::::::'.                - :::::::::::::::-.
1 + -'::::::::::::::::::::::- . . . . . . -':::::::::::::::::::'. . . .
  | :::::::::::::::::::::::::'-         .':::::::::::::::::::::::""----
  | :::::::::::::::::::::::::::'--____-' ::::::::::::::::::::::::::::::
0 +-+-------+-------+--------+-------+-------+--------+-------+-------+-
   0:00    3:00    6:00    9:00    12:00   15:00    18:00   21:00  24:00
```

### stackedArea

Layers that add up. `cat boats.csv | glyphcharts stackedArea`

```text
Boats out

# Ferry   : Fishing   + Kayak   / Lost

120 ┤┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈
    │                                   ____
100 ┤┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈__--""""-"""--.┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈
    │                           .-'"""++++++++++""'-.
 80 ┤┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈_-'"++++++++++++++++++"""-_┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈
    │                    _-"""++++____----------_____++""--.
 60 ┤┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈_--"-----"""""""::::::::::::""""""""--''-.┈┈┈┈┈┈┈┈┈
    │             --""""":::::::__----"""""""""---__::::::::""''-__
 40 ┤___------""""":::::___----"""################""""---__:::::"""""---
    │"""":::::____----"""""##############################""""---___::::"
 20 ┤"""""""""""""##############################################""""""""
    │###################################################################
  0 └───────────────────────────────────────────────────────────────────
     Jan   Feb  Mar   Apr   May   Jun   Jul   Aug   Sep   Oct  Nov   Dec
```

### stream

Layers around a middle line. `cat boats.csv | glyphcharts stream`

```text
Boats out

                                _----"""""""----_
                          _---""""""++++++++"""""""--__
                   __--"""""+++++++++ Kayak ++++++++"""""--__
          _____---"-----_____+++++++++++++++++++++___------"""---___
--"""""""""-"""""::::::::""""""""---------------""""::::::::::"""-""""""
::::::::::::::::::::::::::::::::::::::::::::::::::::: Fishing ::::::::::
""""""""""""""""""""""---------------------------------------------"""""
########################################################################
---------____#####################################################__----
             ""---__################# Ferry ###############__--"""
                    ""---__###########################_---"
                           ""--__###############_---""
                                 ""-----------""
Jan   Feb   Mar    Apr   May   Jun    Jul   Aug   Sep    Oct   Nov   Dec
```

### column

One upright bar for each thing. `glyphcharts column Mon=3 Tue=5 Wed=8`

```text
Rain

                                                 286
                                                ▁▁▁▁▁
                                                █████  241
                                                █████ ▆▆▆▆▆
                         168               179  █████ █████
                        ▄▄▄▄▄  142   131  ▇▇▇▇▇ █████ █████
                        █████ ▆▆▆▆▆ ▃▃▃▃▃ █████ █████ █████
                    74  █████ █████ █████ █████ █████ █████   77
              31  ▆▆▆▆▆ █████ █████ █████ █████ █████ █████ ▆▆▆▆▆   24
  18    12  ▃▃▃▃▃ █████ █████ █████ █████ █████ █████ █████ █████ ▂▂▂▂▂
▀▀▀▀▀─▀▀▀▀▀─▀▀▀▀▀─▀▀▀▀▀─▀▀▀▀▀─▀▀▀▀▀─▀▀▀▀▀─▀▀▀▀▀─▀▀▀▀▀─▀▀▀▀▀─▀▀▀▀▀─▀▀▀▀▀─
 Jan   Feb   Mar   Apr   May   Jun   Jul   Aug   Sep   Oct   Nov   Dec
```

### bar

One flat bar for each thing. `glyphcharts bar 3 5 8`

```text
Cats seen, by street

Harbor St  ██████████████████████████████████████████████████████████ 41

Fish Lane  █████████████████████████████████████████████████████▊ 38

Bakery Row ████████████████████████ 17

School Rd  ████████████▊ 9

Dog St · · █▍ 1
```

### diverging

Bars either side of zero. `glyphcharts diverging Mon=-4 Tue=6 Wed=-11`

```text
The ferry, against the timetable

              -4 min ▐███████│ Mon
                             │
                         Tue │███████████▍ +6 min
                             │
-11 min █████████████████████│ Wed
                             │
                         Thu │█████▋ +3 min
                             │
                         Fri │██████████████████████████████████ +18 min
                             │
                  -2 min ████│ Sat
```

### waterfall

How one total became another. `glyphcharts waterfall Start=120 Sold=-48 Baked=60`

```text
Buns in the bakery



   120         -48
█████████▔▔▔▒▒▒▒▒▒▒▒▒                  +60          -7
█████████   ▒▒▒▒▒▒▒▒▒               █████████▔▔▔▒▒▒▒▒▒▒▒▒       94
█████████   ▒▒▒▒▒▒▒▒▒               █████████            ▔▔▔█████████
█████████   ▒▒▒▒▒▒▒▒▒      -31      █████████               █████████
█████████            ▔▔▔▒▒▒▒▒▒▒▒▒   █████████               █████████
█████████               ▒▒▒▒▒▒▒▒▒   █████████               █████████
█████████                        ▔▔▔                        █████████
█████████                                                   █████████
█████████                                                   █████████
────────────────────────────────────────────────────────────────────────
   Dawn       School       Crew        Oven        Dog         Noon
```

### histogram

How often each size turns up. `glyphcharts histogram 3 4 4 5 5 5 6 9`

```text
Fish, as told

   │
15 ┤┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈
   │                            ▇▇▇▇▇▇▇
   │                            ███████              ▁▁▁▁▁▁▁
10 ┤┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈███████┈┈┈┈┈┈┈┈┈┈┈┈┈┈███████┈┈┈┈┈┈┈┈┈┈┈┈
   │                            ███████▇▇▇▇▇▇▇▂▂▂▂▂▂▂███████
   │                     ▆▆▆▆▆▆▆████████████████████████████
 5 ┤┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈███████████████████████████████████┈┈┈┈┈┈┈┈┈┈┈┈
   │       ▇▇▇▇▇▇▇▇▇▇▇▇▇▇███████████████████████████████████
   │▁▁▁▁▁▁▁█████████████████████████████████████████████████▆▆▆▆▆▆▆
 0 └▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀─────
    0     10     20     30     40     50     60     70     80     90
```

### box

The middle half and the strays. `cat fish.csv | glyphcharts box`

```text
The same fish

            :         .---+-.     :          :          :          :
Measured    o  |------+:::#:+------| oo
            :         '---+-'     :          :          :          :
                                  .-----+-------.
Told        :    |----------------+:::::#:::::::+----------|       :
                                  '-----+-------'
            :          :          :  .-------------+-----.         :
Remembered                |----------+:::::::::::::#:::::+-----------|
            :          :          :  '-------------+-----'         :

            +----------+----------+----------+----------+----------+----
            0          20         40         60         80        100
```

### violin

The whole shape of a spread. `cat fish.csv | glyphcharts violin`

```text
The same fish

                :      _---""""--_  :         :         :         :
Measured      -------""::::::@::::""--------
                :      "---____--"  :         :         :         :

                :         : ____------""""""----------___         :
Told         ---------"""""":::::::::::::@:::::::::::::::"""-------
                :         : """"------______----------"""         :

                :         :    ___------------------""""""-----___:
Remembered           -------"""::::::::::::::::::::@::::::::::::::"""---
                :         :    """------------------______-----""":

            ----+---------+---------+---------+---------+---------+-----
                0         20        40        60        80       100
```

### ridge

One curve behind another. `cat days.csv | glyphcharts ridge`

```text
Temperature by day

                           .----.
                         .'      '.
                      .-'      .-""""-.          _____
Jan _______________--"       .'      _---___---""     "---______________
                          _-'     .-'     '-. ---------_
Feb --------------------""      .-    .-"""""-_ ---__   ""--------------
                           __--'    .-   _----_"--_  ""---___
Mar """""""""""""""""""""""      _-'  .-'      '-. ""--__    """""""""""
Apr ----------------------------"   .- .-""""-.   "--_   "--------------
                                __-' -____     '--_   "---__
May """"""""""""""""""""""""""""  ..-"    "-.      "--__    """"""""""""
Jun __________________________---_---_       "--__      ""-----_________
                              .-'     '-.         """"---___
Jul -----------------------.-"""-.       '--___________     """---------
                     ___.-'       '-                   ""-----______
Aug """""""""""""""""_.'            '--_______----------___         """"
Sep ----------------"                                      """----------
    0    3    6    9    12   15   18   21   24   27   30   33   36   39
```

### bullet

A measure against its target. `echo 'Rain,1389,1500' | glyphcharts bullet`

```text
Against a normal year

Rain ████████████████████████████████████████▊···┃········ 1,383 / 1,500

Sun  █████████████████████████████████████████┃███········ 2,210 / 2,000

Fog  ███████████████████████████▏░░░░░·······┃············       41 / 60
```

### dumbbell

The gap between two numbers. `echo 'Mayor,5,61' | glyphcharts dumbbell`

```text
One fish, measured and told

         ○ measured   ● told

Captain        ┊ ○━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━●          ┊          ┊
               ┊          ┊          ┊          ┊          ┊          ┊
Baker          ┊          ○━●        ┊          ┊          ┊          ┊
               ┊          ┊          ┊          ┊          ┊          ┊
Mayor     ○━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━●
               ┊          ┊          ┊          ┊          ┊          ┊
         ──────┬──────────┬──────────┬──────────┬──────────┬──────────┬─
               10         20         30         40         50         60
```

### slope

Before and after. `printf ',2016,2026\nCats,31,88\n' | glyphcharts slope`

```text
Ten years

      2016                                                    2026

People 140 @------______
                        """"""------------______
                                                """"""------@ 112 People

                                                      ___---@ 88 Cats
                                          ___------"""
                              ___------"""          ____----@ 60 Goats
                  ___------"""      ____--------""""
   Cats 31 @---"""  ____--------""""
  Goats 18 @----""""
```

### scatter

Two numbers for each thing. `cat heat.csv | glyphcharts scatter`

```text
Ice cream and heat                                            sold a day

    |
200 + . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
    |                                                   .       . .
    |                                                        .  .  _ - -
150 + . . . . . . . . . . . . . . . . . . . . . . . . . .o......o". . .
    |                                  .           ... - '.`     .
    |                     .      .       .. ._ . . " .  o ..
100 + . . . . . . . . . . . ... .......-.-.". . . . . . . . . . . . . .
    |                  .      ._ . ' o     o       .
    |       ..   .    ._ . . "..     .
 50 + . . ... ._....."o . . ... . . . . . . . . . . . . . . . . . . . .
    | .  . -.o                .
    |-o"    o
  0 +O-------+-------+-------+-------+-------+-------+-------+-------+--
     18      20      22      24      26      28      30      32   34  °C
```

### bubble

A scatter with sizes. `echo '3,40,31,Harbor' | glyphcharts bubble`

```text
Beaches: walk, shade, size

   |
80 + . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
   |                                              /'"'\
70 + . . . . . . . . . . . . . . . . . . . . . . | Hill  . . . . . . . .
   |                                              \._./
60 + . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
   |
50 + . . ,-----, . . . . . . . . . . . . . . . . . . . . . . . . . . . .
   |    /`     '\
40 + . .| Harbor . . . . . . . . . . . . . . . . . . . . . . . . . . . .
   |    \.     ./                                              ._.
30 + . . '-----' . . . . . . ..-----.. . . . . . . . . . . . . | | Rock.
   |                         |'     \                          '"`
20 + . . . . . . . . . . . . |. Bay /. . . . . . . . . . . . . . . . . .
   |                          "-___-`
10 ++-------+-------+-------+-------+-------+-------+-------+-------+---
    2       3       4       5       6       7       8       9       10
```

### heatmap

A table where dark means more. `cat fog.csv | glyphcharts heatmap`

```text
Fog                                                         days a month

       Jan  Feb  Mar  Apr  May  Jun  Jul  Aug  Sep  Oct  Nov  Dec
4 am  ▒▒▒▒▒▓▓▓▓▓▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒░░░░░···············░░░░░▒▒▒▒▒▒▒▒▒▒
6 am  ███████████████▓▓▓▓▓▒▒▒▒▒░░░░░···············░░░░░▒▒▒▒▒▓▓▓▓▓
8 am  ▒▒▒▒▒▓▓▓▓▓▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒░░░░░···············░░░░░▒▒▒▒▒▒▒▒▒▒
10 am ░░░░░░░░░░░░░░░·············································
noon  ····························································
2 pm  ····························································

      0 ··░░▒▒▒▒▓▓██ 18
```

### calendar

A year of days. `cat days.csv | glyphcharts calendar`

```text
Night market, stalls a night

    Jan Feb Mar  Apr May  Jun Jul Aug  Sep Oct Nov  Dec
Mon  ··················░░░░░▒▒▒▒░░▒░░▒·▒·░·░░············
     ···············░··░░░░░▒▒▒░░▒░▒▒░▒░░░░░·············
Wed  ·········░░░·▒▒▒▒░▒░▓▒▒▒▒▒▒▓▒▓▒░▒▒▒▒▒▒▒░·░·░··░·····
    ··················░▒·░·░▒░▒░░▒▒▒▒░·░·░···░···········
Fri ·░░░░░▒▒▒·▒▒▒░▒▒▒▒▒▓▒▒▒███▓▓▒▓███▓▓▒▓▒▒▒▒▒▒░░░░░·░░░
    ░▒░░·░░░▒░░▒▒▒▒▒▒▒▒▓▒▒█▓█▓▓█▓█▓▓▓▒▒▒▒▒▒▒▒▒░▒▒▒░▒··░·
    ·················░░░░░░░░░▒▒▒░░░░░░▒░░··░···········
```

### candlestick

Open, high, low and close. `cat prices.csv | glyphcharts candlestick`

```text
Price of squid

60 + . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
   |
   |                                      |
50 + . . . . . . . . . . .O.#. . . .|.O.O.O.#. . . . . . . . . . . . . .
   |                      O #   | | O | |   # | |
   ||                   | O # # O O         # O #   | |
40 +#. . . . . . . . . .O. . .#.O. . . . . .|.|.|.#.O.#.|.|. . . . . . .
   |#                 O O     | |                     # O # O O
   |# |             | O                               |   | |
30 +|.#.#.O.#. . .|.O.O. . . . . . . . . . . . . . . . . . . . . . . . .
   |  |     #   | O O |
   |        | # O |
20 ++---+---+---|---+---+---+---+---+---+---+---+---+---+---+-----------
    1   3   5   7   9   11  13  15  17  19  21  23  25  27  29
```

### pie

Parts of a whole. `glyphcharts pie Rice=31 Trees=24 Beach=14`

```text
What works as bait

                              ..=== ///_.
           Cheese 5% ----- .////`== #######.
            Luck 11% --- .//////.== #########.
                        /_"//////.= ##########.
                       /++++_"////` ###########.
                       ++++++++\"\. ############   Shrimp 41%
           Squid 17%   +++++++++++\ ############
                       ++++++++"_:::.\##########
                       \+++"./:::::::\\########'
                        "/:::::::::::::"######'
                         "::::::::::::::.####"
                           ":::::::::::::\\"
           Bread 26% ---------"":::::::""
```

### donut

The same, with room in the middle. `glyphcharts donut Rice=31 Trees=24 Beach=14`

```text
What works as bait

                              ..=== ///_.
           Cheese 5% ----- .////`== #######.
            Luck 11% --- .//////.== \########.
                        /_"////"       "######.
                       /++++_"           "#####.
                       +++++\             `#####   Shrimp 41%
           Squid 17%   +++++     1,204     #####
                       +++++\     fish    ,#####
                       \+++"..           .#####'
                        "/:::::.        ######'
                         "::::::::::::::.####"
                           ":::::::::::::\\"
           Bread 26% ---------"":::::::""
```

### rose

Petals around a compass. `glyphcharts rose N=12 E=22 S=14 W=26`

```text
Wind                                                                days

                                    N
                              ............
                           ...           .....
                       NW..             ,===. . NE
                       ..        ,____. ======...
                      ..       ...====.========\..
                     .. ,..  ..=== == =====/""   ..
                     .  =====\.""=\`"/=""./====   .
                    W.  =========/    /========   . E
                     .  =====/"._//,.\=_."\====   .
                     .. `""_/####' == ===/.  "   ..
                      ./#########.====./ .       .
                       `######## /====\        ..
                       SW\#####"              . SE
                           "\#/           ...
                             .............
                                    S
```

### radar

One shape across many measures. `glyphcharts radar Sweet=8 Salty=5 Warm=9`

```text
Night market, tasted

                                  Sweet
                                 ......
                              ....-'@.....
                          ......'`  .'-.  ....
                 Crowded... .-`        '.    ... Salty
                        . @/        .   '-.  . .
                        .  |   .        . @.   .
                        .  \               \.  .
                        .  |        .       \. .
                        .  ',  .        .    \..
                        . . @----.__.        .\.
                    Late...         @"""""""---@ Warm
                          ....            ....
                              ....  . ....
                                 ......
                                  Loud
```

### waffle

A hundred squares. `glyphcharts waffle Rice=31 Trees=24 Beach=45`

```text
The island by use

# # # # o o + : . .   # Rice 31%
# # # o o o + : . .
# # # o o o + : . .   o Trees 24%
# # # o o o + : . .
# # # o o o + : . .   + Beach 14%
# # # o o + + : . .
# # # o o + + : . .   : Houses 9%
# # # o o + + : . .
# # # o o + + . . .   . Goats 22%
# # # o o + : . . .
```

### treemap

Parts of a whole as fields. `glyphcharts treemap Rice=31 Trees=24 Beach=14`

```text
The island by use

┌─────────────────────┬────────────────┬───────────────┬───────────────┐
│ Rice ▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒│ Trees ▒▒▒▒▒▒▒▒▒│ Beach    ·   ·│ Goats    ·   ·│
│ 31% ▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒│ 24% ▒▒▒▒▒▒▒▒▒▒▒│ 14%    ·   ·  │ 8% ·   ·   ·  │
│▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒│▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒│  ·   ·   ·   ·│  ·   ·   ·   ·│
│▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒│▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒│·   ·   ·   ·  │·   ·   ·   ·  │
│▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒│▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒│  ·   ·   ·   ·├───────┬───────┤
│▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒│▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒│·   ·   ·   ·  │ Road  │ Foot… │
│▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒│▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒│  ·   ·   ·   ·│ 5%   ·│ 5%   ·│
│▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒│▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒│·   ·   ·   ·  │·   ·  │·   ·  │
│▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒│▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒├───────────────┤  ·   ·│  ·   ·│
│▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒│▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒│ Houses ·   ·  │·   ·  │·   ·  │
│▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒│▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒│ 9%   ·   ·   ·├───────┴───────┤
│▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒│▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒│·   ·   ·   ·  │ Temple 4%  ·  │
│▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒│▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒│  ·   ·   ·   ·│  ·   ·   ·   ·│
└─────────────────────┴────────────────┴───────────────┴───────────────┘
```

### venn

What two or three groups share. `glyphcharts venn --json '{"sets":[{"label":"A","size":9},{"label":"B","size":7}],"overlaps":[{"sets":[0,1],"size":3}]}'`

```text
Boat owners

                         Own a boat  Can swim
                           ......  ._/......_.
                        _::::::::/==\............
                      /::::::::/======\...........
                     :::::::::=== 19 ===...........
                    :::::::::|==========\...........
                    ::: 25 ::============.... 35 ...
                    :::::::::===""//""===...........
                    \::::::::.##########_..........'
                     \::::::==\## 9 ###/==\........
                      "::::= 7 \#####/=====\....."
                         "\======""/=== 9 =|..."
                          `//////////\"""""""
                           \//// 15 ///////
                            "////////////"
                               "//////""
                               Admit it
```

### funnel

How many are left after each step. `glyphcharts funnel Came=84 Wet=41 Swam=17`

```text
The New Year swim

Said they'd swim  ███████████████████████████████████████████  120  100%
                  ███████████████████████████████████████████
                     ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░
Came to the beach       ▐█████████████████████████████▌         84   70%
                        ▐█████████████████████████████▌
                             ░░░░░░░░░░░░░░░░░░░░░
Got wet                         ███████████████                 41   34%
                                ███████████████
                                   ░░░░░░░░░
Swam                                ▐█████▌                     17   14%
                                    ▐█████▌
```

### sankey

Where things go. `echo 'Net,Market,40' | glyphcharts sankey`

```text
Where the fish goes

#"""""""--------____
#:::::::::::::::::::"""""""-----#------------------------------#
#:::::::::::::::::::::::::::::::#------------------------------# Cats
# Net ::::::::::::::::::::::::::#"""""---__             _--""""# 21 kg
# 54 kg ::::::::::::::::::::::::# Market ++""--_    .--"--"
#---___""--------_____::::::::::# 46 kg ++++++++".-'--"
#_:::::""--_          """""_____#++++++++++++++-'-'+++""------_#
# """"---_::""--_  __---"""-""""#"""----__++.-'-'++++++++++++++#
          ""__---""""_                  _--'-'__+++++++++++++++#
 _____----"""" "--__::"---___      __--"--'     "---__+++++++++#
#"""""___           "--__::::"""#""---"               "----____# Dinner
# Line =="""""--------___""-----#------------------------------# 60 kg
# 24 kg __==================="""# Home ////////////////////////#
          """""--------_________# 35 kg ///////////////////////#
                  _____---------#------------------------------#
# Luck ------"""""""
```

### flow

Steps, questions and arrows. `echo 'Windy? -> Stay: yes' | glyphcharts flow`

```text
Should the ferry sail

                                 /--------------\
                                <  Is it windy?  >
                                 \-+----+-----+-/
                                   | no | yes ^
                         .---------'    |     '-----.
                         |              '-------.   |
                         v                      v   |
               /--------------------\    .----------+---.
              <  Is the captain up?  >   | Wait an hour |
               \----+-----+----+----/    '--------------'
                    | yes | no ^
                  .-'     |    '-.
                  |       '---.  |
                  v           v  |
               .------.   .------+.
               | Sail |   | Knock |
               '------'   '-------'
```

### org

Who answers to whom. `printf 'Mayor\n  Harbor\n  Cats\n' | glyphcharts org`

```text
Who runs it

                               ╔═══════════╗
                               ║ The mayor ║
                               ╚═════╤═════╝
                                     │
                ╭────────────────────┴──┬──────────────────╮
          ╭─────┴────╮            ╭─────┴────╮       ╭─────┴────╮
          │  Harbor  │            │  Market  │       │   Cats   │
          │ 4 people │            │ 2 people │       │ 0 people │
          ╰─────┬────╯            ╰─────┬────╯       ╰──────────╯
                │                       │
           ╭────┴─────╮           ╭─────┴─────╮
       ╭───┴───╮  ╭───┴───╮  ╭────┴───╮  ╭────┴───╮
       │ Boats │  │ Ropes │  │ Stalls │  │ Lights │
       ╰───────╯  ╰───────╯  ╰────────╯  ╰────────╯
```

### network

Things and the ties between them. `echo 'Ann,Bo' | glyphcharts network`

```text
Who waves to whom

                                   .@.Eli
                                 .-` '-.
                               .'`     '-.
                         Dee.@+-----------@.Fay
                         ..'`               "-_
                       .-`                     '-.
                    _-"                          ''..
                ..@'Cy                           Gus'@-_
           ..--"`,'                                  '| "'--_
     Bo @+"`     /                                    ',     "+@ Hal
          '.    |`                                     \  ..-"
            "-..|                                   Ida @'`
              '@ Ann
               '|
                ',
                 \
                  x Jo
```

### gantt

What happens when. `echo 'Paint,2026-01-10,2026-03-20' | glyphcharts gantt`

```text
The year in jobs

Paint the pier  ████████████ ┊    ┊    ┊    ┊    │    ┊   ┊    ┊    ┊
                    ┊   ┊    ┊    ┊    ┊    ┊    │    ┊   ┊    ┊    ┊
Wait for paint      ┊   ┊  █████░░░    ┊    ┊    │    ┊   ┊    ┊    ┊
                    ┊   ┊    ┊    ┊    ┊    ┊    │    ┊   ┊    ┊    ┊
Boat race  · ·      ┊   ┊    ┊    ┊ ◆  ┊    ┊    │    ┊   ┊    ┊    ┊
                    ┊   ┊    ┊    ┊    ┊    ┊    │    ┊   ┊    ┊    ┊
Monsoon  · · ·      ┊   ┊    ┊    ┊    ███████████████████████ ┊    ┊
                    ┊   ┊    ┊    ┊    ┊    ┊    │    ┊   ┊    ┊    ┊
Paint it again      ┊   ┊    ┊    ┊    ┊    ┊    │    ┊   ┊   ██░░░░░░░░
                ────┬───┬────┬────┬────┬────┬────│────┬───┬────┬────┬───
                   Feb Mar  Apr  May  Jun  Jul  Aug  Sep Oct  Nov  Dec
```

### gauge

One reading on a dial. `glyphcharts gauge 72`

```text
Barometer



                     Change
                     ......
                .//#########,:\.
        Rain ./#######\\\\#\::::::.  Fair
           .#####/"          "\:::::.
          /####"       hPa      ":::::
         ####/                    \::::
        /###/          _     _     \::::
       ,####      |   | | |  _|     ::::.
  Storm|###|      | , |_| |  _|     |:::| Dry
       960                          1,050
```

### kpi

One number, large. `glyphcharts kpi 212 --label People`

```text
People, counted twice

▀▀▀▄ ▄█  ▀▀▀▄
 ▄▄▀  █   ▄▄▀
█▄▄▄ ▄█▄ █▄▄▄

▲ 1% from 209

▂▃▁▄▆▅▆█
```

### spark

A chart the height of a word. `glyphcharts spark 3 5 4 8 7 12`

```text
▁▁▁▃▅▄▄▅█▇▃▁
```

### surface

A landscape of numbers. `cat heights.csv | glyphcharts surface --spin`

```text
One stone, dropped

                                          _)xL
                                        _J%%%%&
                                      \J@%%%%%%&
                                ______Y$000%%%%%&
                        __+UU******#%%%##@QQoZZ$Q&
                     _JO+===+=+++*O@;Q%%%%@@@@@@Q(,
  ___..            \OT--:----==+++$%L"%%%%@@@@@@@@@o,
  J+:.......  ,,, JQT.....::--==+Q@#=.J%%%%@@@@@@@@@Q,
  J+L......:-+O")@%=.   ...:--==T@@#+. Q%%@@@@@@@@@@#=.
  J++L  ..-=Y`_@@@@Q,     ..:--=$@%*+:.?%%@@@@@@@@0\Q-.
  J+++L .:=&+)@@@@@@QL,   ..:--\@@%*+-. )@@@@@@@@\JO-:.    `-,
  'X+++L.-*Q@@@@@@@@@@@Q|_ .:-Z@@%%*+-:  $@@@@YZU+=-:.     .!*Qxx- _J,
    "X++L|#%@@@@@@@@@@@@@@@QQx|TYYTTT|;_|+ZUQ*+==--:...    .-*Q&`\/T..
      `T++*%@@@@@@@@@@@@@@@@@%%%%%%%#*****+++===---........:=&T_/|....
        `T+*@@@@@@@@@@@@@@@@%%%%%%#*****++++===----:.....:-|;_?|......
          `T++$@@@@@@@@@@@@%%%%%%#*****+++++====-----:---UZ\V|........
             "X+Q@@@@@@@@@@%%%%%%#*****++++++=========U+OZT...........
               "X+*Q$0@QYYYY$00%%%#******++++++++VVTTTT........
                 "V++++++++T|:..T?$0O******0YY::.........
                   `T++++++.........:!TTTT........
                     `T++++.................
                       `"X+..........
                          "....
```

### torus

A donut chart that is a donut. `glyphcharts torus Shrimp=41 Bread=26 Squid=17 --spin`

```text
What works as bait, actual size

                         ____
                  _)xQ@####** **QQQo+__
               )J%%##****+++* ****#####*oL_
            _J%%#**++====---- ++++**#%%%##*U;.
           J%QOQ*==-:::.:;... ::--=++*#@@@##*+|.
         \@%%#*U-:......'.... ....::T++*%@@%#*+|.           Shrimp 41%
        \%%%#*+-::....              .'TO*%%@%#*+-.
        @%%#*+-:...                    `T#%%%%*+-.          Bread 26%
       J%%%#*+=...                       T%%%#*+-:.
       J%%@%#*=:.                        J%%%#++-..         Squid 17%
       J#%@@%#*X|.                      _@%%#*+=:..
        Q#%@Y|xQU|,                   _J%%#*++-:..          Luck 11%
        '+Z\@@@%#**U,,              .U%##*++=-:...
         `:+*#%@@%%#**Qo+_______xJQ#Q+=++==-:....           Cheese 5%
           `T+**##%%%%##******####***+==-:.....
            .'T=++++**********++++==--:-=....
               ..T--=========-----::...:".
                  .....::::::..........
                         ........
```

### moon

The moon at a point in its month. `glyphcharts moon 0.36`

```text
       ...:|xxoo+L,
     ....-++++*####QL
   ... .-==+**###%%%%&,
   .  .:-==+*#+++*%@@@@
  .   .-==+*#%#**#%@@@@L
  .   .-=+***#%%%**#@@@L
  .   .-++***#%%%@@@@@@L
   .  .-=+*##%%##%@@@@@
   ... .=+*###%##%%%%Z`
     ....-++***####0T
       ...:TTTTV^T`

      Waxing gibbous
```

### banner

Large letters. `glyphcharts banner High tide`

```text
█  █ ▀█▀ ▄▀▀▀ █  █    ▀▀█▀▀ ▀█▀ █▀▀▄ █▀▀▀
█▀▀█  █  █ ▄▄ █▀▀█      █    █  █  █ █▀▀
█  █ ▄█▄ ▀▄▄█ █  █      █   ▄█▄ █▄▄▀ █▄▄▄
```

<!-- /gallery -->

## Extras

- `wire`: `new Wire(w, h)` draws box lines that join where they meet.
- `raster`: `new Raster(cols, rows)` is a small canvas, two dots by four for every cell, that turns into characters.
- `matchShape(samples)` finds the character that looks most like eight samples of a picture.

All three are what the charts are made with.

## Work on it

```sh
npm install
npm test            # builds, then checks every chart at 12 widths, 9 heights and in 5 charsets
npm run readme      # prints the examples above again
UPDATE=1 npm test   # accept changed drawings
```

MIT. The font is under the SIL Open Font License, see `font/OFL.txt`.
