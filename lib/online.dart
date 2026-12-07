import 'package:flutter/material.dart';
import 'package:webview_flutter/webview_flutter.dart';

/// Online play uses the actual production MathBlitz client and server.
/// No separate matchmaking, account storage, or game engine.
class OnlineArena extends StatefulWidget {
  const OnlineArena({super.key});
  @override State<OnlineArena> createState()=>_OnlineArenaState();
}
class _OnlineArenaState extends State<OnlineArena> {
  static final Uri home=Uri.parse('https://mathblitz-orcin.vercel.app/');
  late final WebViewController controller;
  int progress=0;
  String? error;
  @override void initState(){
    super.initState();
    controller=WebViewController()
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..setNavigationDelegate(NavigationDelegate(
        onProgress:(p){if(mounted)setState(()=>progress=p);},
        onPageStarted:(_){if(mounted)setState(()=>error=null);},
        onWebResourceError:(e){if(mounted && e.isForMainFrame==true)setState(()=>error=e.description);},
        onNavigationRequest:(r){
          final u=Uri.tryParse(r.url);
          return u!=null && u.scheme=='https' && u.host==home.host && u.port==443
            ? NavigationDecision.navigate : NavigationDecision.prevent;
        },
      ))
      ..loadRequest(home);
  }
  @override Widget build(BuildContext context)=>Scaffold(
    appBar:AppBar(title:const Text('ONLINE / MATHBLITZ'),actions:[
      IconButton(tooltip:'Reload arena',onPressed:()=>controller.loadRequest(home),icon:const Icon(Icons.refresh)),
    ]),
    body:SafeArea(child:Column(children:[
      if(progress<100) LinearProgressIndicator(value:progress/100),
      Expanded(child:error==null?WebViewWidget(controller:controller):Center(child:Padding(
        padding:const EdgeInsets.all(20),child:Column(mainAxisSize:MainAxisSize.min,children:[
          const Text('Unable to connect to the arena. Check your network.'),
          const SizedBox(height:12),
          OutlinedButton(onPressed:()=>controller.loadRequest(home),child:const Text('RETRY')),
        ]),
      ))),
    ])),
  );
}
