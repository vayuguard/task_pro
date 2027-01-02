import 'package:flutter/material.dart';
import 'theme.dart';

class FadeSlide extends StatelessWidget {
  const FadeSlide({super.key, required this.child, this.delay = Duration.zero, this.offset = 16});
  final Widget child;
  final Duration delay;
  final double offset;

  @override
  Widget build(BuildContext context) {
    return TweenAnimationBuilder<double>(
      tween: Tween(begin: 0, end: 1),
      duration: const Duration(milliseconds: 420),
      curve: Curves.easeOutCubic,
      builder: (context, value, child) {
        final t = delay == Duration.zero ? value : value;
        return Opacity(
          opacity: t.clamp(0, 1),
          child: Transform.translate(offset: Offset(0, (1 - t) * offset), child: child),
        );
      },
      child: child,
    );
  }
}

class Stagger extends StatelessWidget {
  const Stagger({super.key, required this.index, required this.child});
  final int index;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    return TweenAnimationBuilder<double>(
      tween: Tween(begin: 0, end: 1),
      duration: Duration(milliseconds: 280 + (index.clamp(0, 8) * 45)),
      curve: Curves.easeOutCubic,
      builder: (context, value, child) => Opacity(
        opacity: value,
        child: Transform.translate(offset: Offset(0, (1 - value) * 12), child: child),
      ),
      child: child,
    );
  }
}

class VdCard extends StatelessWidget {
  const VdCard({super.key, required this.child, this.padding = const EdgeInsets.all(16), this.onTap, this.color});
  final Widget child;
  final EdgeInsets padding;
  final VoidCallback? onTap;
  final Color? color;

  @override
  Widget build(BuildContext context) {
    final dark = Theme.of(context).brightness == Brightness.dark;
    final card = AnimatedContainer(
      duration: const Duration(milliseconds: 220),
      padding: padding,
      decoration: BoxDecoration(
        color: color ?? (dark ? Theme.of(context).colorScheme.surface : Vd.raised),
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: dark ? Colors.white10 : Vd.border),
        boxShadow: dark
            ? const []
            : const [BoxShadow(color: Color(0x140F172A), blurRadius: 16, offset: Offset(0, 6))],
      ),
      child: child,
    );
    if (onTap == null) return card;
    return Material(
      color: Colors.transparent,
      child: InkWell(borderRadius: BorderRadius.circular(18), onTap: onTap, child: card),
    );
  }
}

class PageHead extends StatelessWidget {
  const PageHead({super.key, required this.title, this.subtitle, this.eyebrow, this.action});
  final String title;
  final String? subtitle;
  final String? eyebrow;
  final Widget? action;

  @override
  Widget build(BuildContext context) {
    return FadeSlide(
      child: Padding(
        padding: const EdgeInsets.only(bottom: 16),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  if (eyebrow != null)
                    Text(eyebrow!, style: const TextStyle(color: Vd.accent, fontWeight: FontWeight.w700, fontSize: 12, letterSpacing: 0.4)),
                  Text(title, style: Theme.of(context).textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.w800)),
                  if (subtitle != null) ...[
                    const SizedBox(height: 4),
                    Text(subtitle!, style: TextStyle(color: Theme.of(context).brightness == Brightness.dark ? Colors.white70 : Vd.muted)),
                  ],
                ],
              ),
            ),
            ?action,
          ],
        ),
      ),
    );
  }
}

class StatTile extends StatelessWidget {
  const StatTile({super.key, required this.label, required this.value, required this.icon, this.tone = Vd.accent, this.hint});
  final String label;
  final String value;
  final IconData icon;
  final Color tone;
  final String? hint;

  @override
  Widget build(BuildContext context) {
    return VdCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            width: 36,
            height: 36,
            decoration: BoxDecoration(color: tone.withValues(alpha: 0.12), borderRadius: BorderRadius.circular(12)),
            child: Icon(icon, color: tone, size: 20),
          ),
          const SizedBox(height: 12),
          TweenAnimationBuilder<double>(
            tween: Tween(begin: 0, end: 1),
            duration: const Duration(milliseconds: 500),
            builder: (context, t, _) => Opacity(
              opacity: t,
              child: Text(value, style: const TextStyle(fontSize: 26, fontWeight: FontWeight.w800, height: 1)),
            ),
          ),
          const SizedBox(height: 4),
          Text(label, style: const TextStyle(fontWeight: FontWeight.w700)),
          if (hint != null) Text(hint!, style: const TextStyle(color: Vd.muted, fontSize: 12)),
        ],
      ),
    );
  }
}

class StatusChip extends StatelessWidget {
  const StatusChip({super.key, required this.label, this.tone = 'neutral'});
  final String label;
  final String tone;

  @override
  Widget build(BuildContext context) {
    Color bg = Vd.sunken;
    Color fg = Vd.ink;
    switch (tone) {
      case 'accent':
        bg = Vd.accentSoft;
        fg = Vd.accentHover;
      case 'success':
        bg = Vd.successSoft;
        fg = Vd.success;
      case 'warning':
        bg = Vd.warningSoft;
        fg = Vd.warning;
      case 'danger':
        bg = Vd.dangerSoft;
        fg = Vd.danger;
      case 'info':
        bg = Vd.infoSoft;
        fg = Vd.info;
    }
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(999)),
      child: Text(label, style: TextStyle(color: fg, fontSize: 11, fontWeight: FontWeight.w800)),
    );
  }
}

String statusTone(String status) {
  switch (status) {
    case 'Done':
    case 'approved':
      return 'success';
    case 'In Progress':
    case 'pending':
      return 'warning';
    case 'Review':
      return 'info';
    case 'rejected':
      return 'danger';
    default:
      return 'neutral';
  }
}

class EmptyHint extends StatelessWidget {
  const EmptyHint({super.key, required this.text, this.icon = Icons.inbox_outlined});
  final String text;
  final IconData icon;

  @override
  Widget build(BuildContext context) {
    return VdCard(
      child: Column(
        children: [
          Icon(icon, color: Vd.faint, size: 36),
          const SizedBox(height: 8),
          Text(text, textAlign: TextAlign.center, style: const TextStyle(color: Vd.muted)),
        ],
      ),
    );
  }
}

class ErrorBanner extends StatelessWidget {
  const ErrorBanner({super.key, required this.message});
  final String message;
  @override
  Widget build(BuildContext context) {
    if (message.isEmpty) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: VdCard(
        color: Vd.dangerSoft,
        child: Text(message, style: const TextStyle(color: Vd.danger, fontWeight: FontWeight.w600)),
      ),
    );
  }
}

class PulseButton extends StatefulWidget {
  const PulseButton({super.key, required this.label, required this.onPressed, this.busy = false, this.enabled = true, this.icon = Icons.fingerprint});
  final String label;
  final VoidCallback? onPressed;
  final bool busy;
  final bool enabled;
  final IconData icon;
  @override
  State<PulseButton> createState() => _PulseButtonState();
}

class _PulseButtonState extends State<PulseButton> with SingleTickerProviderStateMixin {
  late final AnimationController pulse = AnimationController(vsync: this, duration: const Duration(milliseconds: 1400))..repeat(reverse: true);

  @override
  void dispose() {
    pulse.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return ScaleTransition(
      scale: Tween(begin: 0.98, end: 1.03).animate(CurvedAnimation(parent: pulse, curve: Curves.easeInOut)),
      child: FilledButton.icon(
        onPressed: widget.enabled && !widget.busy ? widget.onPressed : null,
        icon: widget.busy
            ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
            : Icon(widget.icon),
        label: Text(widget.busy ? 'Working…' : widget.label),
      ),
    );
  }
}

class LoadingBody extends StatelessWidget {
  const LoadingBody({super.key});
  @override
  Widget build(BuildContext context) {
    return const Center(child: CircularProgressIndicator());
  }
}
