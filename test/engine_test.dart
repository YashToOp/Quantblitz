import 'dart:math';
import 'package:flutter_test/flutter_test.dart';
import 'package:math_blitz/engine.dart';
void main(){
  test('decimal parser is exact and accepts equivalent formatting',(){
    expect(Rational.parseDecimal('-.50'),Rational(-1,2));
    expect(Rational.parseDecimal('12.3400'),Rational(617,50));
    expect(Rational.parseDecimal('1e3'),isNull);
    expect(Rational(1,8).decimal,'0.125');
    expect(Rational(2,3).decimal,'2/3');
  });
  test('randomized questions and independent answer reconstruction',(){
    final engine=Engine(Random(42));
    Rational parse(String s){if(s.contains('/')){final p=s.split('/').map(int.parse).toList();return Rational(p[0],p[1]);}return Rational.parseDecimal(s)!;}
    for(final l in Level.values){
      for(var i=0;i<10000;i++){
        final q=engine.next(l,easyDecimal:true);
        final parts=q.expression.split(' ');final a=parse(parts[0]),b=parse(parts[2]);
        final expected=switch(parts[1]){'+' => a+b,'−'=>a-b,'×'=>a*b,'÷'=>a/b,_=>throw StateError('unknown op')};
        expect(q.answer,expected);expect(q.accepts(q.solution),isTrue);
        if(q.typed){expect(q.options,isEmpty);expect([Operation.decimalAdd,Operation.decimalSubtract],contains(q.operation));}
        else{expect(q.options.toSet().length,4);expect(q.options.where(q.accepts).length,1);}
        if(l!=Level.easy)expect([Operation.decimalMultiply,Operation.decimalDivide],isNot(contains(q.operation)));
      }
    }
  });
  test('clock remains within configured maximum',(){for(var cap=5;cap<=30;cap++){for(final l in Level.values){expect(l.seconds(cap),inInclusiveRange(2,cap));}}});
}
