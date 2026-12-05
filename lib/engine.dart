import 'dart:math';

enum Level { easy, medium, hard }
enum Mode { mix, ramp, adaptive, duel, benchmark }
enum Operation { add, subtract, multiply, divide, decimalAdd, decimalSubtract, fraction, decimalMultiply, decimalDivide }

extension LevelInfo on Level {
  String get label => ['EASY', 'MEDIUM', 'HARD'][index];
  int seconds(int maxSeconds) => (maxSeconds * [0.43, 0.70, 1.0][index]).round().clamp(2, maxSeconds).toInt();
}

class Rational {
  final int n, d;
  factory Rational(int n, [int d = 1]) {
    if (d == 0) throw ArgumentError('Zero denominator');
    if (d < 0) { n = -n; d = -d; }
    final gcd = n.abs().gcd(d);
    return Rational._(n ~/ gcd, d ~/ gcd);
  }
  const Rational._(this.n, this.d);
  Rational operator +(Rational b) => Rational(n*b.d+b.n*d, d*b.d);
  Rational operator -(Rational b) => Rational(n*b.d-b.n*d, d*b.d);
  Rational operator *(Rational b) => Rational(n*b.n, d*b.d);
  Rational operator /(Rational b) => Rational(n*b.d, d*b.n);
  String get fraction => d == 1 ? '$n' : '$n/$d';
  String get decimal {
    if (d == 1) return '$n';
    var den = d, twos = 0, fives = 0;
    while (den % 2 == 0) { den ~/= 2; twos++; }
    while (den % 5 == 0) { den ~/= 5; fives++; }
    if (den != 1) return fraction;
    final places = max(twos, fives), scale = pow(10, places).toInt();
    final digits = (n.abs() * (scale ~/ d)).toString().padLeft(places+1, '0');
    return '${n < 0 ? '-' : ''}${digits.substring(0,digits.length-places)}.${digits.substring(digits.length-places)}';
  }
  static Rational? parseDecimal(String text) {
    final t = text.trim().replaceAll('−','-');
    if (t.length > 18 || !RegExp(r'^-?(?:\d+(?:\.\d*)?|\.\d+)$').hasMatch(t)) return null;
    final negative = t.startsWith('-');
    final parts = (negative ? t.substring(1) : t).split('.');
    final decimals = parts.length == 2 ? parts[1] : '';
    final number = int.tryParse('${parts[0]}$decimals');
    if (number == null) return null;
    return Rational(negative ? -number : number, pow(10,decimals.length).toInt());
  }
  @override bool operator ==(Object other) => other is Rational && n == other.n && d == other.d;
  @override int get hashCode => Object.hash(n,d);
}

class Question {
  final String expression;
  final Rational answer;
  final Level level;
  final Operation operation;
  final bool typed, decimal;
  final List<String> options;
  const Question(this.expression,this.answer,this.level,this.operation,this.typed,this.decimal,this.options);
  String get solution => decimal ? answer.decimal : answer.fraction;
  bool accepts(String value) => typed ? Rational.parseDecimal(value) == answer : value == solution;
}

class Engine {
  final Random random;
  Engine([Random? random]) : random = random ?? Random();
  final List<String> _recent = [];
  int range(int low,int high) => low+random.nextInt(high-low+1);
  Level choose(Mode mode,int completed,List<bool> recent) {
    final x = random.nextDouble();
    if (mode == Mode.ramp) {
      final stage = min(3, completed ~/ 12);
      final easy = [0.85,0.55,0.30,0.15][stage];
      final med = [0.15,0.35,0.45,0.35][stage];
      return x < easy ? Level.easy : x < easy+med ? Level.medium : Level.hard;
    }
    if (mode == Mode.adaptive) {
      final acc = recent.isEmpty ? .7 : recent.where((v)=>v).length/recent.length;
      final easy = acc < .55 ? .72 : acc < .8 ? .42 : .18;
      final med = acc < .55 ? .23 : acc < .8 ? .40 : .42;
      return x < easy ? Level.easy : x < easy+med ? Level.medium : Level.hard;
    }
    final e = mode == Mode.duel || mode == Mode.benchmark ? .30 : .46;
    final m = mode == Mode.duel || mode == Mode.benchmark ? .40 : .34;
    return x < e ? Level.easy : x < e+m ? Level.medium : Level.hard;
  }
  Question next(Level level,{bool fractions=true,bool easyDecimal=false}) {
    for (int attempt=0; ;attempt++) {
      final q = _make(level,fractions,easyDecimal);
      if (!_recent.contains(q.expression) || attempt >= 20) {
        _recent.add(q.expression); if (_recent.length>24) _recent.removeAt(0);
        return q;
      }
    }
  }
  Question _make(Level l,bool fractions,bool easyDecimal) {
    final pool = [Operation.add,Operation.subtract,Operation.multiply,Operation.divide,Operation.decimalAdd,Operation.decimalSubtract,Operation.decimalAdd,Operation.decimalSubtract,if(fractions) Operation.fraction,if(easyDecimal && l==Level.easy) ...[Operation.decimalMultiply,Operation.decimalDivide]];
    final op = pool[random.nextInt(pool.length)];
    final k = l.index;
    Rational a,b,answer;
    String symbol;
    var decimal = false, typed = false;
    switch(op) {
      case Operation.add:
      case Operation.subtract:
        a=Rational(range(2,[49,399,4999][k])); b=Rational(range(2,[49,499,4999][k]));
        symbol=op==Operation.add?'+':'−'; answer=op==Operation.add?a+b:a-b; break;
      case Operation.multiply:
        a=Rational(range(2,[12,35,99][k])); b=Rational(range(2,[12,25,99][k])); symbol='×'; answer=a*b; break;
      case Operation.divide:
        b=Rational(range(2,[9,19,39][k])); answer=Rational(range(2,[12,35,99][k])); a=b*answer; symbol='÷'; break;
      case Operation.decimalAdd:
      case Operation.decimalSubtract:
        decimal=true; typed=true;
        a=Rational(range(1,[99,9999,99999][k]),pow(10,range(1,k+1)).toInt());
        b=Rational(range(1,[99,9999,99999][k]),pow(10,range(1,k+1)).toInt());
        if(a.d==1 && b.d==1) a=a+Rational(1,10);
        symbol=op==Operation.decimalAdd?'+':'−'; answer=op==Operation.decimalAdd?a+b:a-b; break;
      case Operation.fraction:
        a=Rational(range(1,[9,19,39][k]),range(2,[6,13,27][k]));
        b=Rational(range(1,[9,19,39][k]),range(2,[6,13,27][k]));
        if(a.d==1 && b.d==1) a=a+Rational(1,3);
        final f=range(0,2); symbol=['+','−','×'][f]; answer=f==0?a+b:f==1?a-b:a*b; break;
      case Operation.decimalMultiply:
        decimal=true; a=Rational(range(1,49),10); b=Rational(range(2,5)); symbol='×'; answer=a*b; break;
      case Operation.decimalDivide:
        decimal=true; b=Rational(range(2,5)); answer=Rational(range(1,49),10); a=answer*b; symbol='÷'; break;
    }
    String fmt(Rational r)=>decimal?r.decimal:r.fraction;
    final options=<String>{fmt(answer)};
    if(!typed) {
      final candidates = <Rational>[answer.n == 0 ? Rational(1) : Rational(-answer.n,answer.d),answer+Rational(1),answer-Rational(1),answer+Rational(10),answer-Rational(10)];
      if(op==Operation.multiply) { candidates.addAll([answer+a,answer-b,answer+a+b]); }
      if(op==Operation.fraction) { candidates.addAll([Rational(a.n+b.n,a.d+b.d),Rational(answer.n+1,answer.d),Rational(answer.n-1,answer.d)]); }
      if(decimal) {candidates.addAll([answer+Rational(1,10),answer-Rational(1,10)]);}
      candidates.shuffle(random);
      for(final c in candidates) { if(options.length>=4) break; if(op!=Operation.multiply && op!=Operation.divide || c.n>=0) options.add(fmt(c)); }
      for(int i=1;options.length<4;i++) {options.add(fmt(answer+Rational(i)));}
    }
    final list=typed?<String>[]:options.toList();
    list.shuffle(random);
    return Question('${fmt(a)} $symbol ${fmt(b)}',answer,l,op,typed,decimal,list);
  }
}
