import 'package:flutter_test/flutter_test.dart';
import 'package:math_blitz/main.dart';
import 'package:math_blitz/engine.dart';

void main(){
  test('30 second ceiling starts at 6, 9.9, 15 seconds',(){
    final p=PressureController();
    expect(p.deadline(30,Level.easy,false),6000);
    expect(p.deadline(30,Level.medium,false),9900);
    expect(p.deadline(30,Level.hard,false),15000);
    expect(p.deadline(30,Level.hard,true),16800);
    expect(p.deadline(30,Level.hard,false,redline:true),11700);
  });
  test('fast correct answers tighten deadlines; misses restore headroom',(){
    final p=PressureController();
    for(var i=0;i<40;i++){p.observe(true,.3);}
    expect(p.factor,.5);
    final low=p.deadline(30,Level.hard,false);
    for(var i=0;i<40;i++){p.observe(false,1);}
    expect(p.factor,greaterThan(.5));
    expect(p.deadline(30,Level.hard,false),greaterThan(low));
  });
  test('adaptive deadlines stay in bounds for arbitrarily long sessions',(){
    final p=PressureController();
    for(var i=0;i<10000;i++){
      p.observe(i%5!=0,.4);
      for(final l in Level.values){
        for(final cap in [5,15,30]){
          for(final typed in [false,true]){
            expect(p.deadline(cap,l,typed),inInclusiveRange(1500,(cap*1000*.65).round()));
            expect(p.deadline(cap,l,typed,redline:true),inInclusiveRange(1500,(cap*1000*.65).round()));
          }
        }
      }
    }
  });
}
