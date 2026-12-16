import { Injectable } from '@angular/core';

/**
 * Local copy of CM `services/pageslide-size.service.ts`. The CM version reads the framework `ScreenSize`
 * service; the breakpoints below are the same values, read from the window width instead.
 */
@Injectable({
  providedIn: 'root'
})
export class PageslideSizeService {
  /* For xs there is no minimum, so CM uses the max width (575) divided by 2. */
  xsSize = 575 / 2;
  smSize = 576;
  mdSize = 768;
  lgSize = 992;
  xlSize = 1200;

  getPageslideScreenSizeByPercent(percent: number): number {
    return this.getPageslideScreenSize(true) * (percent / 100);
  }

  getPageslideScreenSize(fullWidth?: boolean): number {
    if (fullWidth === true) {
      return window.innerWidth;
    }
    const w = window.innerWidth;
    if (w >= 1200) return this.xlSize;
    if (w >= 992) return this.lgSize;
    if (w >= 768) return this.mdSize;
    if (w >= 576) return this.smSize;
    return this.xsSize;
  }
}
