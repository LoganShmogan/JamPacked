import 'package:flutter_test/flutter_test.dart';
import 'package:jampacked/services/auth_service.dart';
import 'package:jampacked/services/convex_client.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../fixtures.dart' as fixtures;
import '../helpers.dart';

const me = {'_id': 'u1', 'name': 'Sam', 'email': 'sam@example.com'};

Future<String?> storedBusiness() async =>
    (await SharedPreferences.getInstance()).getString('business_today');
String today() => DateTime.now().toIso8601String().substring(0, 10);

/// A backend where signing in finds Sam, who belongs to [list].
FakeConvex withBusinesses(List<Map<String, dynamic>> list) =>
    FakeConvex({'auth:signIn': (_) => me, 'businesses:mine': (_) => list});

void main() {
  setUp(() => SharedPreferences.setMockInitialValues({}));

  group('AppUser', () {
    test('fromJson and role helpers', () {
      final u = AppUser.fromJson(me);
      expect(
        [u.id, u.name, u.email, u.role],
        ['u1', 'Sam', 'sam@example.com', ''],
      );
      expect(u.isManager, isFalse);
      final m = u.withRole('manager');
      expect([m.id, m.name, m.role], ['u1', 'Sam', 'manager']);
      expect(m.isManager, isTrue);
      expect(m.isAdmin, isFalse);
      expect(userWith('admin').isManager, isTrue);
      expect(userWith('admin').isAdmin, isTrue);
      expect(userWith('staff').isManager, isFalse);
    });
  });

  group('Business', () {
    test('fromJson with and without optional fields', () {
      final b = Business.fromJson(
        fixtures.business(openCAs: 2, archived: true),
      );
      expect(
        [b.id, b.name, b.programme, b.role],
        ['b1', 'Kai Cafe', 'NP2', 'admin'],
      );
      expect([b.archived, b.isOwner, b.openCorrectiveActions], [true, true, 2]);
      final bare = Business.fromJson({
        '_id': 'b2',
        'name': 'X',
        'programme': 'custom',
        'role': 'staff',
      });
      expect(
        [bare.sectors, bare.archived, bare.isOwner, bare.openCorrectiveActions],
        [<String>[], false, false, 0],
      );
    });
  });

  group('following Clerk', () {
    test('signed out: finishes loading with nobody signed in', () async {
      final convex = FakeConvex();
      final auth = AuthService(convex, FakeClerk());
      var notified = 0;
      auth.addListener(() => notified++);
      await auth.restore();
      expect([auth.loading, auth.user], [false, null]);
      expect(notified, 1);
      expect(convex.calls, isEmpty);
      expect(await convex.authToken!(), isNull);
    });

    test(
      'signed in: links the account once and loads their businesses',
      () async {
        final convex = withBusinesses([
          fixtures.business(),
          fixtures.business(id: 'b2', name: 'Bakery', role: 'staff'),
        ]);
        final clerk = FakeClerk(signedIn: true);
        final auth = AuthService(convex, clerk);
        await auth.restore();
        expect(auth.user?.name, 'Sam');
        expect(auth.businesses.map((b) => b.name), ['Kai Cafe', 'Bakery']);
        expect(auth.business, isNull); // two to choose from
        expect(await convex.authToken!(), 'jwt');
        clerk.notifyListeners(); // e.g. a token refresh
        await pumpEventQueue();
        expect(convex.callsTo('auth:signIn'), hasLength(1));
      },
    );

    test('signing in later links then; signing out clears', () async {
      final convex = withBusinesses([fixtures.business()]);
      final clerk = FakeClerk();
      final auth = AuthService(convex, clerk);
      await auth.restore();
      clerk.signInAs();
      await pumpEventQueue();
      expect(auth.user?.name, 'Sam');
      expect(auth.business?.id, 'b1'); // the only one, picked automatically
      await clerk.signOut();
      expect(
        [auth.user, auth.business, auth.businesses],
        [null, null, isEmpty],
      );
    });

    test("reopens today's business, but not yesterday's", () async {
      final list = [
        fixtures.business(),
        fixtures.business(id: 'b2', name: 'Bakery', role: 'staff'),
      ];
      SharedPreferences.setMockInitialValues({
        'business_today': 'b2|${today()}',
      });
      final auth = AuthService(withBusinesses(list), FakeClerk(signedIn: true));
      await auth.restore();
      expect(auth.business?.name, 'Bakery');
      expect(auth.user?.role, 'staff');

      SharedPreferences.setMockInitialValues({
        'business_today': 'b2|2000-01-01',
      });
      final later = AuthService(
        withBusinesses(list),
        FakeClerk(signedIn: true),
      );
      await later.restore();
      expect(later.business, isNull);
    });

    test('picks the only open business automatically', () async {
      final auth = AuthService(
        withBusinesses([
          fixtures.business(),
          fixtures.business(id: 'old', name: 'Old', archived: true),
        ]),
        FakeClerk(signedIn: true),
      );
      await auth.restore();
      expect(auth.business?.id, 'b1');
      expect(auth.user?.isAdmin, isTrue);
      expect(await storedBusiness(), 'b1|${today()}');
    });

    test(
      "ignores today's choice when that business has been archived",
      () async {
        SharedPreferences.setMockInitialValues({
          'business_today': 'old|${today()}',
        });
        final auth = AuthService(
          withBusinesses([
            fixtures.business(id: 'old', name: 'Old', archived: true),
            fixtures.business(),
            fixtures.business(id: 'b2', name: 'Bakery'),
          ]),
          FakeClerk(signedIn: true),
        );
        await auth.restore();
        expect(auth.business, isNull);
      },
    );

    test(
      'a refused sign-in shows why, without retrying, until signed out',
      () async {
        final convex = FakeConvex({
          'auth:signIn': fails('Verify your email address first'),
        });
        final clerk = FakeClerk(signedIn: true);
        final auth = AuthService(convex, clerk);
        await auth.restore();
        expect(
          [auth.user, auth.loading, auth.error],
          [null, false, 'Verify your email address first'],
        );
        clerk.notifyListeners();
        await pumpEventQueue();
        expect(convex.callsTo('auth:signIn'), hasLength(1));
        await auth.logout();
        expect([auth.error, clerk.signedIn], [null, false]);
      },
    );
  });

  group('timeSignUp', () {
    test('records once from when the sign-in screen showed', () async {
      final convex = FakeConvex({'analytics:recordTask': (_) => null});
      final auth = signedIn(convex);
      auth.timeSignUp(); // never saw the sign-in screen
      auth.signUpStarted = DateTime.now().subtract(const Duration(minutes: 2));
      auth.timeSignUp();
      auth.timeSignUp();
      final call = convex.callsTo('analytics:recordTask').single;
      expect(call.args['businessId'], 'b1');
      expect(call.args['task'], 'signUp');
      expect(call.args['durationMs'], greaterThanOrEqualTo(120000));
    });

    test('needs a business', () {
      final convex = FakeConvex();
      (signedIn(convex)
            ..business = null
            ..signUpStarted = DateTime.now())
          .timeSignUp();
      expect(convex.calls, isEmpty);
    });
  });

  group('selectBusiness / switchBusiness / loadBusinesses', () {
    test(
      'select sets the role and remembers it for today; switch forgets',
      () async {
        final convex = withBusinesses([
          fixtures.business(),
          fixtures.business(id: 'b2', name: 'Bakery', role: 'staff'),
        ]);
        final auth = signedIn(convex);
        var notified = 0;
        auth.addListener(() => notified++);
        await auth.selectBusiness(Business('b2', 'Bakery', 'NP3', 'staff'));
        expect(auth.business?.id, 'b2');
        expect(auth.user?.role, 'staff');
        expect(await storedBusiness(), 'b2|${today()}');

        await auth.switchBusiness();
        expect(auth.business, isNull);
        expect(auth.user?.role, '');
        expect(await storedBusiness(), isNull);
        expect(auth.businesses, hasLength(2)); // reloaded, but nothing picked
        expect(notified, 3);
      },
    );
  });

  group('deleteAccount', () {
    test(
      "deletes the JamPacked account, then Clerk's, and signs out",
      () async {
        SharedPreferences.setMockInitialValues({
          'business_today': 'b1|${today()}',
        });
        final convex = FakeConvex({'auth:deleteAccount': (_) => null});
        final auth = signedIn(convex);
        await auth.deleteAccount();
        expect(convex.callsTo('auth:deleteAccount'), hasLength(1));
        expect((auth.clerk as FakeClerk).deletes, 1);
        expect(auth.user, isNull);
        expect(await storedBusiness(), isNull);
      },
    );

    test(
      "keeps the Clerk account when JamPacked refuses (last admin)",
      () async {
        SharedPreferences.setMockInitialValues({});
        final auth = signedIn(
          FakeConvex({
            'auth:deleteAccount': fails(
              'Make someone else an admin of Kai Cafe first, or archive it',
            ),
          }),
        );
        await expectLater(
          auth.deleteAccount(),
          throwsA(isA<ConvexException>()),
        );
        expect((auth.clerk as FakeClerk).deletes, 0);
        expect(auth.user, isNotNull);
      },
    );
  });

  group('logout', () {
    test("signs out of Clerk and forgets today's business", () async {
      SharedPreferences.setMockInitialValues({
        'business_today': 'b1|${today()}',
      });
      final auth = signedIn(FakeConvex());
      await auth.logout();
      expect(
        [auth.user, auth.business, auth.businesses],
        [null, null, isEmpty],
      );
      expect((auth.clerk as FakeClerk).signOuts, 1);
      expect(await storedBusiness(), isNull);
    });
  });
}
