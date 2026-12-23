# vim-format.min.js

A script build of [vim-format](https://www.npmjs.com/package/vim-format) 1.0.16, VIM's own reader for the open .vim
file format (source: github.com/vimaec/vim-format, `src/ts`). `compliance/check/` uses it to read the parameters a
.vim file carries, in the browser, with no upload. It includes pako 2.2.0, which vim-format uses to unzip.

Kept on openbep.com rather than loaded from a CDN, so opening a model file contacts no other site.

How it was made (from an empty folder):

```
npm i vim-format@1.0.16 esbuild
echo "const V=require('vim-format/dist/index.js');self.VimFormat={BFast:V.BFast,VimDocument:V.VimDocument};" > entry.js
npx esbuild entry.js --bundle --minify --format=iife --platform=browser --outfile=vim-format.min.js
```

then the three-line licence comment at the top of the file.

## Licences

vim-format: MIT licence (package.json `"license": "MIT"`, author VIM). pako: MIT licence and zlib licence.

```
The MIT License

Copyright (c) VIM AEC (vim-format); Copyright (C) 2014-2017 by Vitaly Puzrin and Andrei Tuputcyn (pako)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
```

The zlib part of pako (the deflate code ported from zlib by Jean-loup Gailly and Mark Adler) is under the zlib licence:
this software is provided 'as-is', without any express or implied warranty; it may be used for any purpose, including
commercial applications, and altered and redistributed freely, provided the origin is not misrepresented, altered
versions are plainly marked as such, and this notice is not removed or altered from any source distribution.
