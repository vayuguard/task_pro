using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;

class FixWebLogo {
  static void Main() {
    string srcPath = @"F:\task_manager_vg\public\vayudesk_logo.png";
    // Prefer enhanced jpg if png somehow opaque; rebuild from transparent source jpg if present
    string alt = @"C:\Users\vayug\.cursor\projects\f-task-manager-vg\assets\vayudesk-logo-transparent.jpg";
    string input = System.IO.File.Exists(alt) ? alt : srcPath;

    using (var srcImg = Image.FromFile(input))
    using (var bmp = new Bitmap(srcImg.Width, srcImg.Height, PixelFormat.Format32bppArgb)) {
      using (var g = Graphics.FromImage(bmp)) {
        g.Clear(Color.Transparent);
        g.DrawImage(srcImg, 0, 0, srcImg.Width, srcImg.Height);
      }
      StripWhite(bmp);

      // Crop to content with small pad
      int minX = bmp.Width, minY = bmp.Height, maxX = 0, maxY = 0;
      for (int y = 0; y < bmp.Height; y++) {
        for (int x = 0; x < bmp.Width; x++) {
          if (bmp.GetPixel(x, y).A > 16) {
            if (x < minX) minX = x; if (y < minY) minY = y;
            if (x > maxX) maxX = x; if (y > maxY) maxY = y;
          }
        }
      }
      int pad = 28;
      minX = Math.Max(0, minX - pad); minY = Math.Max(0, minY - pad);
      maxX = Math.Min(bmp.Width - 1, maxX + pad); maxY = Math.Min(bmp.Height - 1, maxY + pad);
      int cw = maxX - minX + 1, ch = maxY - minY + 1;

      using (var cropped = bmp.Clone(new Rectangle(minX, minY, cw, ch), PixelFormat.Format32bppArgb)) {
        // Square canvas, content centered
        int side = Math.Max(cw, ch);
        using (var square = new Bitmap(side, side, PixelFormat.Format32bppArgb)) {
          using (var g = Graphics.FromImage(square)) {
            g.Clear(Color.Transparent);
            g.InterpolationMode = InterpolationMode.HighQualityBicubic;
            g.DrawImage(cropped, (side - cw) / 2, (side - ch) / 2, cw, ch);
          }
          // Master web logo 1024
          SaveScaled(square, 1024, @"F:\task_manager_vg\public\vayudesk_logo.png");
          // Favicons
          SaveScaled(square, 32, @"F:\task_manager_vg\public\favicon-32.png");
          SaveScaled(square, 48, @"F:\task_manager_vg\public\favicon.png");
          SaveScaled(square, 180, @"F:\task_manager_vg\public\apple-touch-icon.png");
          // Also overwrite old jpg path consumers by writing a png copy name they might cache - keep jpg as transparent-looking by rewriting logo file they used
          Console.WriteLine("OK bounds=" + minX + "," + minY + "->" + maxX + "," + maxY + " side=" + side);
        }
      }
    }
  }

  static void StripWhite(Bitmap bmp) {
    var rect = new Rectangle(0, 0, bmp.Width, bmp.Height);
    var data = bmp.LockBits(rect, ImageLockMode.ReadWrite, PixelFormat.Format32bppArgb);
    int stride = Math.Abs(data.Stride);
    byte[] buf = new byte[stride * bmp.Height];
    Marshal.Copy(data.Scan0, buf, 0, buf.Length);
    for (int y = 0; y < bmp.Height; y++) {
      int row = y * stride;
      for (int x = 0; x < bmp.Width; x++) {
        int i = row + x * 4;
        byte b = buf[i], gv = buf[i + 1], r = buf[i + 2];
        int avg = (r + gv + b) / 3;
        int chroma = Math.Max(r, Math.Max(gv, b)) - Math.Min(r, Math.Min(gv, b));
        if (avg >= 245 && chroma < 18) buf[i + 3] = 0;
        else if (avg >= 228 && chroma < 22) buf[i + 3] = (byte)Math.Max(0, Math.Min(255, (248 - avg) * 12));
        else if (avg >= 205 && chroma < 16) buf[i + 3] = (byte)Math.Max(0, Math.Min(255, (230 - avg) * 6));
      }
    }
    Marshal.Copy(buf, 0, data.Scan0, buf.Length);
    bmp.UnlockBits(data);
  }

  static void SaveScaled(Bitmap src, int size, string path) {
    using (var outBmp = new Bitmap(size, size, PixelFormat.Format32bppArgb))
    using (var g = Graphics.FromImage(outBmp)) {
      g.Clear(Color.Transparent);
      g.InterpolationMode = InterpolationMode.HighQualityBicubic;
      g.SmoothingMode = SmoothingMode.HighQuality;
      g.PixelOffsetMode = PixelOffsetMode.HighQuality;
      g.DrawImage(src, 0, 0, size, size);
      outBmp.Save(path, ImageFormat.Png);
    }
  }
}
