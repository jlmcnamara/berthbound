"""Deterministic PNG share card. No network, font download or Python package needed."""
import datetime
import struct
import zlib
from unicodedata import normalize

# Monochrome glyph masks, generated from Pillow's bundled default font.
GLYPHS = {
    'A': (0, 0, 48, 48, 40, 40, 120, 68, 68, 132, 0, 0),
    'B': (0, 0, 120, 68, 68, 64, 124, 68, 68, 120, 0, 0),
    'C': (0, 0, 120, 68, 132, 128, 128, 132, 68, 120, 0, 0),
    'D': (0, 0, 120, 68, 66, 66, 66, 66, 68, 120, 0, 0),
    'E': (0, 0, 124, 64, 64, 64, 120, 64, 64, 124, 0, 0),
    'F': (0, 0, 124, 64, 64, 64, 120, 64, 64, 64, 0, 0),
    'G': (0, 0, 120, 76, 132, 128, 156, 132, 76, 116, 0, 0),
    'H': (0, 0, 66, 66, 66, 66, 126, 66, 66, 66, 0, 0),
    'I': (0, 0, 64, 64, 64, 64, 64, 64, 64, 64, 0, 0),
    'J': (0, 0, 8, 8, 8, 8, 8, 72, 72, 48, 0, 0),
    'K': (0, 0, 68, 72, 88, 112, 112, 88, 72, 68, 0, 0),
    'L': (0, 0, 64, 64, 64, 64, 64, 64, 64, 124, 0, 0),
    'M': (0, 0, 99, 99, 99, 85, 85, 85, 93, 73, 0, 0),
    'N': (0, 0, 98, 98, 82, 82, 74, 74, 70, 70, 0, 0),
    'O': (0, 0, 56, 68, 130, 130, 130, 130, 68, 56, 0, 0),
    'P': (0, 0, 120, 68, 68, 68, 120, 64, 64, 64, 0, 0),
    'Q': (0, 0, 56, 68, 130, 130, 130, 130, 68, 62, 0, 0),
    'R': (0, 0, 120, 68, 68, 68, 120, 76, 68, 68, 0, 0),
    'S': (0, 0, 56, 68, 64, 48, 12, 4, 68, 56, 0, 0),
    'T': (0, 0, 124, 16, 16, 16, 16, 16, 16, 16, 0, 0),
    'U': (0, 0, 68, 68, 68, 68, 68, 68, 68, 56, 0, 0),
    'V': (0, 0, 132, 68, 68, 72, 40, 40, 48, 48, 0, 0),
    'W': (0, 0, 140, 204, 76, 84, 83, 83, 51, 35, 0, 0),
    'X': (0, 0, 68, 72, 40, 48, 48, 40, 72, 196, 0, 0),
    'Y': (0, 0, 68, 68, 40, 56, 16, 16, 16, 16, 0, 0),
    'Z': (0, 0, 124, 12, 8, 16, 16, 32, 96, 124, 0, 0),
    '0': (0, 0, 112, 216, 136, 136, 136, 136, 216, 112, 0, 0),
    '1': (0, 0, 48, 112, 16, 16, 16, 16, 16, 16, 0, 0),
    '2': (0, 0, 48, 72, 8, 8, 16, 32, 64, 120, 0, 0),
    '3': (0, 0, 112, 200, 8, 48, 8, 136, 136, 112, 0, 0),
    '4': (0, 0, 8, 24, 40, 40, 72, 124, 8, 8, 0, 0),
    '5': (0, 0, 120, 64, 128, 240, 200, 8, 136, 112, 0, 0),
    '6': (0, 0, 112, 200, 136, 240, 136, 136, 136, 112, 0, 0),
    '7': (0, 0, 248, 24, 16, 16, 32, 32, 64, 64, 0, 0),
    '8': (0, 0, 112, 136, 136, 112, 136, 136, 136, 112, 0, 0),
    '9': (0, 0, 112, 136, 136, 136, 120, 136, 152, 112, 0, 0),
    ' ': (0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0),
    '-': (0, 0, 0, 0, 0, 0, 192, 0, 0, 0, 0, 0),
    '.': (0, 0, 0, 0, 0, 0, 0, 0, 0, 128, 0, 0),
    ',': (0, 0, 0, 0, 0, 0, 0, 0, 0, 128, 0, 0),
    ':': (0, 0, 0, 0, 128, 0, 0, 0, 0, 128, 0, 0),
    '%': (0, 0, 228, 168, 168, 80, 20, 42, 42, 78, 0, 0),
    '<': (0, 0, 0, 0, 0, 24, 96, 96, 16, 8, 0, 0),
    '>': (0, 0, 0, 0, 0, 96, 24, 24, 32, 64, 0, 0),
    '&': (0, 0, 56, 64, 68, 62, 100, 68, 68, 60, 0, 0),
    '/': (0, 0, 32, 32, 0, 64, 64, 64, 128, 128, 0, 0),
}

def draw_share_card(path, data):
    width, height = 1200, 630
    bg, paper, muted, accent, rail = (21,23,26), (247,246,242), (174,183,193), (134,190,238), (51,63,78)
    pixels = bytearray(bytes(bg) * width * height)

    def rect(x, y, w, h, color):
        if not w or not h:
            return
        assert 0 <= x <= x+w <= width and 0 <= y <= y+h <= height
        row = bytes(color) * w
        for j in range(y, y+h):
            i = (j*width+x)*3
            pixels[i:i+w*3] = row

    def label(txt, x, y, size, color):
        txt = normalize('NFKD', txt.upper()).encode('ascii', 'ignore').decode('ascii')
        for i, ch in enumerate(txt):
            for j, bits in enumerate(GLYPHS.get(ch, GLYPHS[' '])):
                for k in range(8):
                    if bits & (128 >> k):
                        rect(x+(i*8+k)*size, y+j*size, size, size, color)

    rect(54, 40, 1092, 3, accent)
    label('BERTHBOUND / PLAYOFF ODDS', 54, 53, 3, accent)
    label('WHO LIFTS MLS CUP?', 54, 94, 6, paper)
    label('CLUB', 54, 188, 2, muted)
    label('CUP WIN CHANCE', 525, 188, 2, muted)
    for i, row in enumerate(data['rows']):
        y = 217+i*64
        rect(54, y+54, 1092, 1, rail)
        label(f'{i+1:02}', 54, y+10, 3, accent)
        label(row['name'][:29], 120, y+12, 2, paper)
        rect(525, y+15, 437, 14, rail)
        rect(525, y+15, round(437*row['p']), 14, accent)
        label(row['label'], 1000, y+7, 3, paper)
    date = datetime.datetime.fromisoformat(data['asOf'].replace('Z', '+00:00'))
    label(f"{date.strftime('%b')} {date.day}, {date.year} UTC / {data['sims']:,} SIMULATIONS", 54, 577, 2, muted)

    def chunk(kind, value):
        return struct.pack('!I',len(value))+kind+value+struct.pack('!I',zlib.crc32(kind+value))
    scan = b''.join(b'\0'+pixels[y*width*3:(y+1)*width*3] for y in range(height))
    path.write_bytes(bytes.fromhex('89504e470d0a1a0a') +
                     chunk(b'IHDR',struct.pack('!2I5B',width,height,8,2,0,0,0)) +
                     chunk(b'IDAT',zlib.compress(scan,9))+chunk(b'IEND',b''))
