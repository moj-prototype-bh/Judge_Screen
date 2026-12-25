'use strict';
const icon = (() => {
  const paths = {
    lock:'M6 10h12a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2zm1 0V7a5 5 0 0 1 10 0v3m-5 5v2',
    folder:'M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v2M3 7v11a2 2 0 0 0 2 2h14l3-9H6l-3 8',
    calendar:'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM7 3v4m10-4v4M3 10h18M7 14h1m3 0h1m4 0h1M7 17h1m3 0h1',
    gavel:'M8 7l6-6m-5 5 9 9m-5-13 9 9m-6 5 7-7M2 20l9-9 2 2-9 9zM12 21h10',
    list:'M9 5h12M9 12h12M9 19h12M3 5h1m-1 7h1m-1 7h1',
    file:'M14 2H5v20h14V7zm0 0v6h5M9 12h6m-6 4h5',
    search:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0zm-2 5 6 6',
    bell:'M5 10a7 7 0 0 1 14 0c0 6 2 6 2 8H3c0-2 2-2 2-8m5 11q2 2 4 0M12 2v1',
    sliders:'M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0zm6 10a2 2 0 1 1-4 0 2 2 0 0 1 4 0z',
    left:'m15 6-6 6 6 6', right:'m9 6 6 6-6 6', down:'m6 9 6 6 6-6',
    check:'m5 12 4 4L19 6', close:'M6 6l12 12M18 6 6 18',
    court:'M2 9V7l10-5 10 5v2H2zm3 3v6m5-6v6m4-6v6m5-6v6M2 21h20',
    clock:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0zM12 6v6l4 2',
    users:'M12 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0zM1 20a7 6 0 0 1 14 0M16 5a3.5 3.5 0 0 1 0 7m2 3q4 1 4 5',
    clip:'M20 11 11 20A6 6 0 1 1 3 11l8-8a4.5 4.5 0 0 1 7 6l-9 9a2.5 2.5 0 0 1-4-3l9-9',
    print:'M6 9V3h12v6M6 17H3V9h18v8h-3M6 14h12v7H6zm11-2h1',
    eye:'M2 12Q12-4 22 12 12 28 2 12zm13 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
    approved:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0zm-14 0 3 3 5-6',
    denied:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0zM9 9l6 6m0-6-6 6',
    inbox:'M3 14h5l2 3h4l2-3h5v7H3zM3 14l3-9h2m8 0h2l3 9M12 2v9M9 8l3 3 3-3',
    edit:'m4 16 12-12 4 4L8 20l-5 1zM13 7l4 4M12 21h9',
    plus:'M12 5v14M5 12h14',
    history:'M3 4v6h6m-6 0a9 9 0 1 1 1 7m8-10v6l3 2',
    info:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0zM12 11v6m0-10v.3',
    copy:'M8 8h12v13H8zM4 16V3h12',
    download:'M12 2v13m-5-5 5 5 5-5M3 15v5h18v-5'
  };
  return name => '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><path d="'+ paths[name] +'"/></svg>';
})();
