using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;

class StripLogoBg {
  static void Main(string[] args) {
    if (args.Length < 2) {
      Console.Error.WriteLine("Usage: StripLogoBg <src> <dstPng> [iconSize...]");
      Environment.Exit(1);
    }
    string src = args[0];
    string dst = args[1];

    using (var srcImg = Image.FromFile(src))
    using (var bmp = new Bitmap(srcImg.Width, srcImg.Height, PixelFormat.Format32bppArgb)) {
      using (var g = Graphics.FromImage(bmp)) {
        g.Clear(Color.Transparent);
        g.DrawImage(srcImg, 0, 0, srcImg.Width, srcImg.Height);
      }

      var rect = new Rectangle(0, 0, bmp.Width, bmp.Height);
      var data = bmp.LockBits(rect, ImageLockMode.ReadWrite, PixelFormat.Format32bppArgb);
      int stride = Math.Abs(data.Stride);
      int bytes = stride * bmp.Height;
      byte[] buf = new byte[bytes];
      Marshal.Copy(data.Scan0, buf, 0, bytes);

      for (int y = 0; y < bmp.Height; y++) {
        int row = y * stride;
        for (int x = 0; x < bmp.Width; x++) {
          int i = row + x * 4;
          byte b = buf[i], gv = buf[i + 1], r = buf[i + 2];
          int maxc = Math.Max(r, Math.Max(gv, b));
          int minc = Math.Min(r, Math.Min(gv, b));
          int avg = (r + gv + b) / 3;
          int chroma = maxc - minc;

          // Pure/near white and low-chroma light pixels -> transparent
          if (avg >= 245 && chroma < 18) {
            buf[i + 3] = 0;
          } else if (avg >= 230 && chroma < 22) {
            int a = Math.Max(0, Math.Min(255, (248 - avg) * 12));
            buf[i + 3] = (byte)a;
          } else if (avg >= 210 && chroma < 16) {
            int a = Math.Max(0, Math.Min(255, (230 - avg) * 6));
            buf[i + 3] = (byte)a;
          }
          // else keep existing alpha (255 from draw)
        }
      }

      Marshal.Copy(buf, 0, data.Scan0, bytes);
      bmp.UnlockBits(data);
      bmp.Save(dst, ImageFormat.Png);
      Console.WriteLine("Wrote " + dst);

      for (int ai = 2; ai < args.Length; ai++) {
        string[] parts = args[ai].Split('|');
        int size = int.Parse(parts[0]);
        string outPath = parts[1];
        MakeSquare(bmp, size, outPath);
        Console.WriteLine("Wrote " + outPath);
      }
    }
  }

  static void MakeSquare(Bitmap logo, int size, string path) {
    using (var canvas = new Bitmap(size, size, PixelFormat.Format32bppArgb))
    using (var g = Graphics.FromImage(canvas)) {
      g.Clear(Color.Transparent);
      g.InterpolationMode = InterpolationMode.HighQualityBicubic;
      g.SmoothingMode = SmoothingMode.HighQuality;
      g.PixelOffsetMode = PixelOffsetMode.HighQuality;
      int pad = (int)(size * 0.08);
      int box = size - 2 * pad;
      double scale = Math.Min((double)box / logo.Width, (double)box / logo.Height);
      int w = (int)(logo.Width * scale);
      int h = (int)(logo.Height * scale);
      int x = (size - w) / 2;
      int y = (size - h) / 2;
      g.DrawImage(logo, x, y, w, h);
      canvas.Save(path, ImageFormat.Png);
    }
  }
}
